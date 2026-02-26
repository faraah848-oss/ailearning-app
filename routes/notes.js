import express from 'express';
import authenticateToken from '../middleware/auth.js';
import Note from '../models/Note.js';
import aiService from '../services/aiService.js';

const router = express.Router();

// Get all notes for a specific document
router.get('/document/:documentId', authenticateToken, async (req, res) => {
    try {
        const notes = await Note.find({
            documentId: req.params.documentId,
            userId: req.user.userId
        }).sort({ pageNumber: 1, createdAt: -1 });

        res.json(notes);
    } catch (error) {
        console.error('❌ Error fetching notes:', error);
        res.status(500).json({ message: 'Error fetching notes', error: error.message });
    }
});

router.post('/', authenticateToken, async (req, res) => {
    try {
        const { documentId, content, pageNumber } = req.body;
        console.log('📝 Creating note:', { documentId, pageNumber, contentLen: content?.length });

        if (!content || !documentId) {
            return res.status(400).json({ message: 'Content and Document ID are required' });
        }

        const note = new Note({
            userId: req.user.userId,
            documentId,
            content,
            pageNumber: pageNumber || 1
        });

        await note.save();
        console.log('✅ Note saved:', note._id);
        res.status(201).json(note);
    } catch (error) {
        console.error('❌ Error creating note:', error);
        res.status(500).json({ message: 'Error creating note', error: error.message });
    }
});

// Delete a note
router.delete('/:id', authenticateToken, async (req, res) => {
    try {
        const note = await Note.findOneAndDelete({
            _id: req.params.id,
            userId: req.user.userId
        });

        if (!note) {
            return res.status(404).json({ message: 'Note not found' });
        }

        res.json({ message: 'Note deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Error deleting note', error: error.message });
    }
});

// Summarize notes for a document using AI
router.post('/summarize', authenticateToken, async (req, res) => {
    try {
        const { documentId } = req.body;

        const notes = await Note.find({
            documentId,
            userId: req.user.userId
        }).sort({ pageNumber: 1 });

        if (notes.length === 0) {
            return res.status(400).json({ message: 'No notes found to summarize' });
        }

        const consolidatedNotes = notes.map(n => `[Page ${n.pageNumber}]: ${n.content}`).join('\n');
        const summary = await aiService.summarizeDocument(consolidatedNotes); // Reuse summary logic

        res.json({ summary });
    } catch (error) {
        res.status(500).json({ message: 'Error summarizing notes', error: error.message });
    }
});

export default router;
