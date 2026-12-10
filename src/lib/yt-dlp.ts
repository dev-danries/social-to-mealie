import { env } from "@/lib/constants";
import type { socialMediaResult } from "@/lib/types";
import { YtDlp, type VideoInfo } from "ytdlp-nodejs";
import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import {downloadMediaWithGalleryDl} from "@/lib/gallery-dl";
import { cleanDescription, descriptionLooksLikeRecipe } from "@/lib/description";

const execFileAsync = promisify(execFile);
const writeFileAsync = promisify(fs.writeFile);
const readFileAsync = promisify(fs.readFile);
const unlinkAsync = promisify(fs.unlink);

const ytdlp = new YtDlp({
    ffmpegPath: env.FFMPEG_PATH,
    binaryPath: env.YTDLP_PATH,
});

async function convertBufferToWav(inputBuffer: Uint8Array, fileExt: string = ""): Promise<Buffer> {
    const tempDir = os.tmpdir();
    // The extension comes from the media's metadata: keep it only if it is a plain extension, so the file name stays
    // inside the temporary directory.
    const bareExt = fileExt.replace(/^\./, '');
    const ext = /^[a-z0-9]{1,10}$/i.test(bareExt) ? `.${bareExt}` : '';
    const inputPath = path.join(tempDir, `input-${Date.now()}${ext}`);
    const outputPath = path.join(tempDir, `output-${Date.now()}.wav`);

    await writeFileAsync(inputPath, inputBuffer);

    try {
        // Arguments, not a shell command line: nothing in the paths is interpreted by a shell.
        await execFileAsync(env.FFMPEG_PATH, [
            "-y", "-i", inputPath, "-acodec", "pcm_s16le", "-ac", "1", "-ar", "16000", "-f", "wav", outputPath,
        ]);
        const buffer = await readFileAsync(outputPath);

        if (buffer.length < 44 || buffer.subarray(0, 4).toString() !== 'RIFF') {
             console.error("Generated WAV file is invalid or too small");
        }
        return buffer;
    } catch (error) {
        console.error("Error converting audio to WAV:", error);
        throw new Error("Failed to convert audio to WAV");
    } finally {
        try { await unlinkAsync(inputPath); } catch {}
        try { await unlinkAsync(outputPath); } catch {}
    }
}

export async function downloadMediaWithYtDlp(
    url: string
): Promise<socialMediaResult> {
    let metadata: VideoInfo;
    try {
        // Metadata first: it carries the post description, which is often the best source for the recipe.
        metadata = (await ytdlp.getInfoAsync(url, {
            cookies: env.COOKIES,
        })) as VideoInfo;
    } catch (error) {
        console.warn("yt-dlp failed to read the post, falling back to gallery-dl:", error);
        try {
            return await downloadMediaWithGalleryDl(url);
        } catch (galleryError) {
            console.error("gallery-dl also failed:", galleryError);
            throw new Error("Failed to download media or metadata with both yt-dlp and gallery-dl");
        }
    }

    const description = cleanDescription(metadata.description);
    const base = {
        thumbnail: metadata.thumbnail,
        description,
        title: metadata.title,
        images: [] as string[],
    };

    // The caption already holds ingredients and method: no need to download and transcribe the audio.
    if (env.SKIP_AUDIO_WHEN_DESCRIPTION_HAS_RECIPE && descriptionLooksLikeRecipe(description)) {
        console.info("Recipe found in the post description, skipping audio download and transcription");
        return { ...base, blob: null, audioSkipped: true };
    }

    try {
        const audioFile = await ytdlp.getFileAsync(url, {
            format: { filter: "audioonly" },
            cookies: env.COOKIES,
        });
        const buffer = await audioFile.bytes();
        const wavBuffer = await convertBufferToWav(buffer, metadata.ext);
        return { ...base, blob: new Blob([new Uint8Array(wavBuffer)], { type: "audio/wav" }) };
    } catch (error) {
        // Keep what we already have (title, description, thumbnail) instead of throwing it away.
        console.warn("Could not get the audio, continuing with the post metadata only:", error);
        return { ...base, blob: null };
    }
}
