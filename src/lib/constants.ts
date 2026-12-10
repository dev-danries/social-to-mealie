import type { envTypes } from "@//lib/types";

export const env: envTypes = {
    OPENAI_URL: process.env.OPENAI_URL?.trim().replace(/\/+$/, "") as string,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY?.trim() as string,
    TRANSCRIPTION_MODEL: (
        process.env.TRANSCRIPTION_MODEL || process.env.TRANSCRIPTION_MODEL
    )?.trim() as string,
    // Optional separate OpenAI-compatible endpoint (base URL, usually ending in /v1) just for audio transcription.
    // When empty, transcription uses OPENAI_URL / OPENAI_API_KEY like before.
    TRANSCRIPTION_URL: process.env.TRANSCRIPTION_URL?.trim().replace(/\/+$/, "") || ("" as string),
    TRANSCRIPTION_API_KEY: process.env.TRANSCRIPTION_API_KEY?.trim() || ("" as string),
    TEXT_MODEL: process.env.TEXT_MODEL?.trim() as string,
    MEALIE_URL: process.env.MEALIE_URL?.trim().replace(/\/+$/, "") as string,
    EXTERNAL_MEALIE_URL: process.env.EXTERNAL_MEALIE_URL?.trim().replace(
        /\/+$/,
        "",
    ) as string,
    MEALIE_API_KEY: process.env.MEALIE_API_KEY?.trim().replace(
        /\n/g,
        "",
    ) as string,
    MEALIE_GROUP_NAME:
        process.env.MEALIE_GROUP_NAME?.trim() || ("home" as string),
    FFMPEG_PATH:
        process.env.FFMPEG_PATH?.trim() || ("/usr/bin/ffmpeg" as string),
    YTDLP_PATH: process.env.YTDLP_PATH?.trim() || ("./yt-dlp" as string),
    EXTRA_PROMPT: process.env.EXTRA_PROMPT?.trim() || ("" as string),
    COOKIES: process.env.COOKIES?.trim() || ("" as string),
    LOCAL_TRANSCRIPTION_MODEL:
        process.env.LOCAL_TRANSCRIPTION_MODEL?.trim() || ("" as string),
    // Off by default: the description and the audio transcription are used together. Set to "true" to skip the audio
    // when the description already holds a full recipe.
    SKIP_AUDIO_WHEN_DESCRIPTION_HAS_RECIPE:
        process.env.SKIP_AUDIO_WHEN_DESCRIPTION_HAS_RECIPE?.trim().toLowerCase() === "true",
};
