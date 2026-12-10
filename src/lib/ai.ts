import {env} from "./constants";
import {createOpenAI} from "@ai-sdk/openai";
import {generateText, NoTranscriptGeneratedError, Output, transcribe} from "ai";
import {z} from "zod";
import {pipeline} from '@huggingface/transformers';
import {WaveFile} from 'wavefile';
import {cleanIngredientLine, stripDecoration} from "./description";

const client = createOpenAI({
    baseURL: env.OPENAI_URL,
    apiKey: env.OPENAI_API_KEY,
});

// Transcription can go to its own server (for example a faster-whisper container) while the text model stays on
// OPENAI_URL. Without TRANSCRIPTION_URL it uses the same provider as the text model.
const transcriptionClient = env.TRANSCRIPTION_URL
    ? createOpenAI({
        baseURL: env.TRANSCRIPTION_URL,
        // Never send the text provider's key to a different server; local servers usually need no key.
        apiKey: env.TRANSCRIPTION_API_KEY || "not-needed",
    })
    : createOpenAI({
        baseURL: env.OPENAI_URL,
        apiKey: env.TRANSCRIPTION_API_KEY || env.OPENAI_API_KEY,
    });
const transcriptionModel = transcriptionClient.transcription(env.TRANSCRIPTION_MODEL);

// Load the local Whisper model once and reuse it, instead of rebuilding the pipeline for every import.
let localTranscriber: Promise<any> | null = null;
function getLocalTranscriber(): Promise<any> {
    if (!localTranscriber) {
        localTranscriber = pipeline('automatic-speech-recognition', env.LOCAL_TRANSCRIPTION_MODEL).catch((err) => {
            localTranscriber = null;
            throw err;
        });
    }
    return localTranscriber as Promise<any>;
}
const textModel = client.chat(env.TEXT_MODEL);

export async function getTranscription(blob: Blob): Promise<string> {
    if (env.LOCAL_TRANSCRIPTION_MODEL) {
        console.info("Using local Whisper model for transcription:", env.LOCAL_TRANSCRIPTION_MODEL);
        const transcriber = await getLocalTranscriber();
        const arrayBuffer = Buffer.from(await blob.arrayBuffer());
        try {
            const wav = new WaveFile(new Uint8Array(arrayBuffer));
            wav.toBitDepth('32f');
            wav.toSampleRate(16000);
            let audioData: any = wav.getSamples();
            const result = await transcriber(audioData);

            if (result && typeof result === 'object' && 'text' in result) {
                return (result as any).text || "";
            }

            return String(result || "");
        } catch (err) {
            console.error('Error transcribing with local Whisper model:', err);
            throw err;
        }
    }

    try {
        const audioBuffer = Buffer.from(await blob.arrayBuffer());

        const result = await transcribe({
            model: transcriptionModel,
            audio: audioBuffer,
        });

        return result.text || "";
    } catch (error) {
        if (
            NoTranscriptGeneratedError.isInstance(error) ||
            (error instanceof Error && error.name === "AI_NoTranscriptGeneratedError")
        ) {
            console.warn("No transcript generated for audio (e.g. music only or silent audio):", error);
            return "";
        }
        console.error("Error in getTranscription (AI SDK):", error);
        throw new Error("Failed to transcribe audio via API");
    }
}

export async function generateRecipeFromAI(
    transcription: string,
    description: string,
    title: string,
    postURL: string,
    thumbnail: string,
    extraPrompt: string,
    tags: string[],
    images: string[],
) {
    const schema = Output.object({
        schema: z.object({
            "@context": z.literal("https://schema.org"),
            "@type": z.literal("Recipe"),
            name: z.string(),
            image: z.string().nullable(),
            url: z.string().nullable(),
            description: z.string(),
            recipeIngredient: z.array(z.string()),
            recipeInstructions: z.array(
                z.object({
                    "@type": z.literal("HowToStep"),
                    text: z.string(),
                })
            ),
            keywords: z.array(z.string()).nullable(),
            nutrition: z.object({
                "@type": z.literal("NutritionInformation"),
                calories: z.string().nullable(),
                carbohydrateContent: z.string().nullable(),
                proteinContent: z.string().nullable(),
                fatContent: z.string().nullable(),
                cholesterolContent: z.string().nullable(),
                fiberContent: z.string().nullable(),
                sugarContent: z.string().nullable(),
                sodiumContent: z.string().nullable(),
            }).nullable()
        }),
    });

    try {
        const hasTranscription = Boolean(transcription?.trim());
        const hasDescription = Boolean(description?.trim());
        const transcriptionContent = hasTranscription
            ? transcription.trim()
            : "No audio transcription is available (the video has no speech, or the audio was not needed)";
        const descriptionContent = hasDescription
            ? description.trim()
            : "The post has no description";

        const userPrompt = `<Metadata>
            Post URL: ${postURL}
            Title: ${title ?? ""}
            Thumbnail: ${thumbnail}
        </Metadata>

        <PostDescription>
        ${descriptionContent}
        </PostDescription>

        <Transcription>
        ${transcriptionContent}
        </Transcription>
        ${
            tags && tags.length > 0 && Array.isArray(tags)
                ? `<keywords>${tags.join(", ")}</keywords>`
                : ""
        }

        ${
            tags && tags.length > 0 && !Array.isArray(tags)
                ? `<keywords>${tags}</keywords>`
                : ""
        }

        Use the thumbnail for the image field and the post URL for the url field.
        Extract ingredients and instructions clearly. Use the post description and the audio transcription together:
        the description is usually the most precise source for exact quantities, while the transcription fills in
        steps, timings and tips that the description leaves out. If they disagree on an amount or a step, prefer the
        description. Ignore hashtags, mentions, calls to follow or like, and promotional text. Never invent
        ingredients or steps that appear in neither source.
        Output must be valid JSON-LD Schema.org Recipe format.
        ${
            extraPrompt.length > 1
                ? ` Also the user requests that:
        ${extraPrompt}`
                : ""
        }
        `;

        const {output} = await generateText({
            model: textModel,
          output: schema,
          allowSystemInMessages: true,
            messages: [
                {
                    role: "system",
                    content: "You are an expert chef assistant. Review the provided recipe information (such as the post description, metadata, images, and audio transcription if available) and extract or refine the recipe for clarity, conciseness, and accuracy.\n" +
                        "Ensure ingredients and instructions are well-formatted and easy to follow.\n" +
                        "recipeIngredient must list EVERY ingredient used anywhere in the recipe, including sauces, dressings, marinades, toppings and garnishes, each with its quantity. Never leave an ingredient only inside the instruction text: if a step mentions an ingredient or amount, that ingredient must also be in recipeIngredient.\n" +
                        "Each entry of recipeIngredient must be exactly ONE ingredient with its quantity. If the source lists several ingredients on one line or separated by symbols, split them into separate entries. Never copy a whole block of text into a single entry.\n" +
                        "Remove decorative symbols and emoji (such as ▶, ⋆, •, ✔) from every ingredient and step, and do not output section headings like 'Ingredients' as entries.\n" +
                        "When the recipe has components (for example a dressing, a sauce or a topping), keep one flat ingredient list and start each of those entries with the component name, such as 'Dressing: 2/3 cup mayonnaise'. Each entry is still a single ingredient.\n" +
                        "Before answering, re-read the instructions and check that every ingredient they mention is in recipeIngredient.\n" +
                        "If the user's extra instructions ask for a unit conversion, apply it to recipeIngredient and to the amounts in the instructions, and do not keep the original units unless asked.\n" +
                        "Correct any obvious errors or omissions.\n" +
                        "Output must be valid JSON-LD Schema.org Recipe format.\n" +
                        "Return unavailable optional values as null instead of omitting them.\n" +
                        "Do not invent nutrition values; use null for nutrition fields that are not reliably available, or null for nutrition if no reliable nutrition data is present.\n" +
                        "Preserve any supplied keywords exactly. If no keywords are supplied, return keywords as null."
                },
                {
                    role: "user",
                    content: [
                        {
                            type: "text" as const,
                            text: userPrompt,
                        },
                        ...images.filter(img => img).map(img => ({
                            type: "image" as const,
                            image: img,
                        }))
                    ],
                }
            ],
        });
        if (output) {
            output.recipeIngredient = output.recipeIngredient.flatMap(cleanIngredientLine);
            output.recipeInstructions = output.recipeInstructions.map((step) => ({
                ...step,
                text: stripDecoration(step.text),
            }));
        }
        return output;
    } catch
        (error) {
        console.error("Error generating recipe with AI:", error);
        throw new Error("Failed to generate recipe structure");
    }
}
