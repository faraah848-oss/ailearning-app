import { pipeline as createPipeline } from '@xenova/transformers';

let generator = null;
let isInitializing = false;
let initError = null;

export async function init() {
    if (isInitializing) return;
    isInitializing = true;
    initError = null;

    try {
        // Initialize local Transformers model (LaMini-Flan-T5-783M)
        if (!generator) {
            console.log('🤖 AI service: Initializing local Transformers model (LaMini-Flan-T5-783M)...');
            generator = await createPipeline('text2text-generation', 'Xenova/LaMini-Flan-T5-783M');
            console.log('✅ AI service: Local Transformers model loaded successfully');
        }

    } catch (error) {
        initError = error.message;
        console.error('❌ AI service: Initialization failed:', error.message);
    } finally {
        isInitializing = false;
    }
}

export function getStatus() {
    if (generator) return 'ready';
    if (isInitializing) return 'loading';
    if (initError) return 'error';
    return 'idle';
}

// --- Utilities ---

function splitTextIntoChunks(text, maxChunkSize = 10000) {
    if (!text) return [];
    if (text.length <= maxChunkSize) return [text];

    const chunks = [];
    let remainingText = text;

    while (remainingText.length > 0) {
        if (remainingText.length <= maxChunkSize) {
            chunks.push(remainingText);
            break;
        }

        // Try to find a good breaking point (paragraph or sentence)
        let breakPoint = remainingText.lastIndexOf('\n\n', maxChunkSize);
        if (breakPoint < maxChunkSize * 0.7) {
            breakPoint = remainingText.lastIndexOf('. ', maxChunkSize);
        }
        if (breakPoint < maxChunkSize * 0.7) {
            breakPoint = maxChunkSize;
        } else {
            breakPoint += 1; // Include the period or newline
        }

        chunks.push(remainingText.substring(0, breakPoint).trim());
        remainingText = remainingText.substring(breakPoint).trim();
    }

    return chunks;
}

function extractKeySentences(text, count = 5) {
    if (!text) return [];

    // First pass: standard sentence splitting
    let sentences = text.split(/[.!?]+[\s\n\r]+/).map(s => s.trim()).filter(s => s.length > 15);

    // Second pass: if not enough, try more lenient splitting (just punctuation)
    if (sentences.length < count) {
        sentences = text.split(/[.!?\n\r]+/).map(s => s.trim()).filter(s => s.length > 10);
    }

    // Third pass: if still not enough, try splitting by commas or semicolons
    if (sentences.length < count) {
        sentences = text.split(/[.!?\n\r,;]+/).map(s => s.trim()).filter(s => s.length > 8);
    }

    if (sentences.length <= count) return sentences;

    return sentences
        .map((s, i) => ({ text: s, score: (s.length / 100) + (10 / (i + 1)) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, count)
        .map(s => s.text);
}

function findRelevantContext(text, query, limit = 2000) {
    const keywords = query.toLowerCase().split(/\s+/).filter(k => k.length > 3);
    const sentences = text.split(/[.!?]+\s+/);
    const scored = sentences.map(s => {
        let score = 0;
        keywords.forEach(k => { if (s.toLowerCase().includes(k)) score++; });
        return { text: s, score };
    });
    const relevant = scored
        .filter(s => s.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(s => s.text)
        .join('. ');
    return relevant.substring(0, limit) || text.substring(0, limit);
}

// --- Implementation ---

const aiService = {
    init,
    getStatus,

    async chatWithDocument(text, question) {
        if (!text || text.trim().length < 20) {
            return "No readable text found in this document. Please ensure it's a standard PDF and not a scanned image without OCR.";
        }


        if (generator) {
            try {
                const context = findRelevantContext(text, question, 1000);
                const prompt = `Context: ${context}\n\nQuestion: ${question}\n\nAnswer:`;
                const output = await generator(prompt, { max_new_tokens: 200, temperature: 0.7 });
                return output[0].generated_text;
            } catch (e) {
                console.error('Local AI chat failed', e);
            }
        }

        return "AI is still warming up. This content appears to be related to: " + findRelevantContext(text, question, 200);
    },

    async summarizeDocument(text) {
        if (!text || text.trim().length <= 1) {
            return "The document appears to be empty or contains no readable text.";
        }

        const maxTokens = 2000;

        if (text.length > maxTokens) {
            console.log(`📏 Text too long (${text.length} chars), splitting into chunks for recursive summarization...`);
            const chunks = splitTextIntoChunks(text, maxTokens);
            const summaries = [];

            for (let i = 0; i < chunks.length; i++) {
                console.log(`⏳ Summarizing chunk ${i + 1}/${chunks.length}...`);
                const chunkSummary = await this.summarizeDocument(chunks[i]);
                summaries.push(chunkSummary);
            }

            const combinedSummary = summaries.join('\n\n');
            if (combinedSummary.length > maxTokens) {
                console.log(`📏 Combined summary too long (${combinedSummary.length} chars), summarizing again...`);
                return await this.summarizeDocument(combinedSummary);
            }
            return combinedSummary;
        }


        if (generator) {
            try {
                const prompt = `Summarize text:\n\n${text}`;
                const output = await generator(prompt, { max_new_tokens: 300, temperature: 0.5 });
                return output[0].generated_text;
            } catch (e) {
                console.error('Local AI summary failed', e);
            }
        }

        return "### Summary\n" + extractKeySentences(text, 5).map(s => `- ${s}`).join('\n');
    },

    async explainConcept(text, concept) {
        if (!text || text.trim().length < 20) {
            return "No readable text found to explain this concept. Please ensure the document contains readable text.";
        }


        if (generator) {
            try {
                const context = findRelevantContext(text, concept, 1500);
                const prompt = `Explain "${concept}" context: ${context}`;
                const output = await generator(prompt, { max_new_tokens: 250, temperature: 0.7 });
                return output[0].generated_text;
            } catch (e) {
                console.error('Local AI explain failed', e);
            }
        }

        return `The term "${concept}" is discussed in the context of: ${extractKeySentences(findRelevantContext(text, concept, 1000), 2).join(' ')}`;
    },

    async generateFlashcards(text, count = 5) {
        if (!text || text.trim().length < 10) {
            return [{ question: "Content too short", answer: "This document contains very little readable text to generate meaningful flashcards." }];
        }

        const maxTokens = 2000;

        if (text.length > maxTokens) {
            console.log(`📏 Text too long for flashcards (${text.length} chars), chunking and sampling...`);
            const chunks = splitTextIntoChunks(text, maxTokens);
            const cardsPerChunk = Math.ceil(count / chunks.length);
            let allCards = [];

            for (const chunk of chunks) {
                const chunkCards = await this.generateFlashcards(chunk, cardsPerChunk);
                allCards = allCards.concat(chunkCards);
            }

            return allCards.slice(0, count);
        }


        // Use local model if available to produce better questions
        if (generator) {
            try {
                let sentences = extractKeySentences(text, count);

                // If we still don't have enough, duplicate some or split
                const initialLength = sentences.length;
                while (sentences.length < count && initialLength > 0) {
                    sentences.push(sentences[sentences.length % initialLength]);
                }

                const cards = [];
                console.log(`🤖 AI: Generating ${sentences.length} questions using local model...`);

                for (const s of sentences) {
                    const prompt = `Generate a short question for this statement: "${s.substring(0, 150)}"\nQuestion:`;
                    const output = await generator(prompt, { max_new_tokens: 50, temperature: 0.7 });
                    let question = output[0].generated_text.trim();

                    // Cleanup question if it's too short or just repeats the statement
                    if (question.length < 5 || question.includes(s.substring(0, 20))) {
                        question = `What is mentioned here: "${s.substring(0, 40)}..."?`;
                    }

                    cards.push({ question, answer: s });
                    if (cards.length >= count) break;
                }

                if (cards.length > 0) return cards.slice(0, count);
            } catch (e) {
                console.error('Local AI flashcard generation failed', e);
            }
        }

        // Heuristic fallback (improved)
        let sentences = extractKeySentences(text, count * 2);
        const cards = [];

        // Try to pair sentences
        for (let i = 0; i < sentences.length && cards.length < count; i += 2) {
            if (sentences[i + 1]) {
                cards.push({
                    question: `Explain the following: "${sentences[i].substring(0, 100)}${sentences[i].length > 100 ? '...' : ''}"`,
                    answer: sentences[i + 1]
                });
            }
        }

        // If still not enough, use single sentences
        if (cards.length < count) {
            for (let i = 0; i < sentences.length && cards.length < count; i++) {
                const isAlreadyUsed = cards.some(c => c.answer === sentences[i]);
                if (!isAlreadyUsed) {
                    cards.push({
                        question: "What is important about this point?",
                        answer: sentences[i]
                    });
                }
            }
        }

        // Final fallback: if count still not met, repeat until count is met
        const initialCardCount = cards.length;
        if (initialCardCount === 0) {
            // Absolute safety net
            cards.push({ question: "Main Concept", answer: text.substring(0, 200) + "..." });
        }

        const cardCountAfterSafety = cards.length;
        while (cards.length < count && cardCountAfterSafety > 0) {
            const original = cards[cards.length % cardCountAfterSafety];
            cards.push({ ...original });
        }

        return cards.slice(0, count);
    },

    async generateQuiz(text, count = 5) {
        if (!text || text.trim().length < 20) {
            return [{
                question: "Could not generate questions",
                options: ["Content too brief", "Insufficient context", "Empty document", "OCR error"],
                correctAnswer: 0,
                explanation: "The document contains too little text to generate a full multiple choice quiz."
            }];
        }

        const maxTokens = 2000;

        if (text.length > maxTokens) {
            console.log(`📏 Text too long for quiz (${text.length} chars), chunking and sampling...`);
            const chunks = splitTextIntoChunks(text, maxTokens);
            const questionsPerChunk = Math.ceil(count / chunks.length);
            let allQuestions = [];

            for (const chunk of chunks) {
                const chunkQuestions = await this.generateQuiz(chunk, questionsPerChunk);
                allQuestions = allQuestions.concat(chunkQuestions);
            }

            return allQuestions.slice(0, count);
        }


        // Heuristic fallback
        const sentences = extractKeySentences(text, count + 10);
        const fallbackOptions = ["This document does not specify", "Option B", "Option C", "Option D"];

        let questions = sentences.slice(0, count).map(s => {
            const options = [s];
            let retries = 0;
            while (options.length < 4 && retries < 20) {
                const distractor = sentences[Math.floor(Math.random() * sentences.length)];
                if (distractor && !options.includes(distractor)) options.push(distractor);
                retries++;
            }

            // Fill remaining with fallback
            while (options.length < 4) {
                const fallback = fallbackOptions[options.length];
                if (!options.includes(fallback)) options.push(fallback);
                else options.push("N/A"); // Last resort
            }

            const shuffled = [...options].sort(() => Math.random() - 0.5);
            return {
                question: "Which of the following points is emphasized in the text?",
                options: shuffled,
                correctAnswer: shuffled.indexOf(s),
                explanation: `The material explicitly states: "${s}"`
            };
        });

        if (questions.length > 0) {
            const initialLength = questions.length;
            while (questions.length < count) {
                questions.push({ ...questions[questions.length % initialLength] });
            }
        }

        return questions.slice(0, count);
    }
};

export default aiService;
