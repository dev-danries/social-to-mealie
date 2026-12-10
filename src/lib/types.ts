export type recipeInfo = {
    postURL: string;
    transcription: string;
    thumbnail: string;
    description: string;
};

export type envTypes = {
    OPENAI_URL: string;
    OPENAI_API_KEY: string;
    TRANSCRIPTION_MODEL: string;
    TRANSCRIPTION_URL: string;
    TRANSCRIPTION_API_KEY: string;
    TEXT_MODEL: string;
    MEALIE_URL: string;
    EXTERNAL_MEALIE_URL: string;
    MEALIE_API_KEY: string;
    MEALIE_GROUP_NAME: string;
    FFMPEG_PATH: string;
    YTDLP_PATH: string;
    EXTRA_PROMPT: string;
    COOKIES: string;
    LOCAL_TRANSCRIPTION_MODEL: string;
    SKIP_AUDIO_WHEN_DESCRIPTION_HAS_RECIPE: boolean;
};

export type recipeResult = {
    name: string;
    description: string;
    imageUrl: string;
    url: string;
};

export type progressType = {
    videoDownloaded: null | boolean;
    audioTranscribed: null | boolean;
    audioSkipped?: boolean;
    recipeCreated: null | boolean;
};

export type socialMediaResult = {
    blob: Blob | null;
    // true when the audio was deliberately not downloaded because the description already holds the recipe
    audioSkipped?: boolean;
    thumbnail: string;
    description: string;
    title: string;
    images: string[];
};

export type tag = {
    id: string;
    groupId: string;
    name: string;
    slug: string;
};

export type Option = {
    label: string;
    value: string;
};
