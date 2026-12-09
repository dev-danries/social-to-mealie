// Heuristic: does a post description already contain a full recipe (ingredients AND method)?
// It is deliberately conservative. A false negative only costs one transcription; a false positive would skip the
// audio and could lose steps that are only spoken in the video.

const INGREDIENT_HEADER =
    /\b(ingredients?|ingredientes|zutaten|ingr[eé]dients?|ingredienti|ingredi[eë]nten)\b/i;
const METHOD_HEADER =
    /\b(instructions?|directions?|method|steps?|preparation|procedure|preparaci[oó]n|instrucciones|procedimiento|elaboraci[oó]n|zubereitung|anleitung|pr[eé]paration|[eé]tapes|preparazione|bereiding)\b/i;

// A line that starts with a quantity (digit or unicode fraction), after optional bullets/emoji.
const QUANTITY_START = /^[^\p{L}\p{N}]*[\d½¼¾⅓⅔⅛]/u;
// "1. Mix the flour..." / "2) Bake for..." / "Step 3: ..."
const NUMBERED_STEP = /^[^\p{L}\p{N}]*(?:\p{L}+\s+)?\d+\s*[.):\-]\s*\p{L}.{15,}/u;
const BULLET = /^\s*[-–•*·▪▫◦✔✅🔸🔹👉]\s*\S/u;

export type DescriptionAnalysis = {
    isRecipe: boolean;
    listLines: number;
    stepLines: number;
};

export function analyzeDescription(description: string | null | undefined): DescriptionAnalysis {
    const text = (description ?? "").trim();
    const empty = { isRecipe: false, listLines: 0, stepLines: 0 };
    if (text.length < 80) return empty;

    const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    let listLines = 0;
    let stepLines = 0;
    for (const line of lines) {
        if (NUMBERED_STEP.test(line)) {
            stepLines++;
        } else if (line.length <= 90 && (QUANTITY_START.test(line) || BULLET.test(line))) {
            listLines++;
        }
    }

    // Headers count only as short standalone lines ("Ingredients:", "📝 Method"), not a word inside a sentence.
    const headerLines = lines.filter((l) => l.length <= 30);
    const hasIngredientHeader = headerLines.some((l) => INGREDIENT_HEADER.test(l));
    const hasMethod = headerLines.some((l) => METHOD_HEADER.test(l)) || stepLines >= 2;

    const isRecipe =
        (hasIngredientHeader && hasMethod && listLines >= 3) ||
        (listLines >= 4 && stepLines >= 2);

    return { isRecipe, listLines, stepLines };
}

export function descriptionLooksLikeRecipe(description: string | null | undefined): boolean {
    return analyzeDescription(description).isRecipe;
}
