
import { Router, json } from 'express';
import { stream, reply } from '../services/inbox.js';
import { verifyMetaBody, requireMetaSignature } from '../middleware/metaSignature.js';
import {
  verify,
  webhook,
  messages,
} from '../controllers/whatsappController.js';
import { auth } from '../middleware/authMiddleware.js';
import { runReminders } from '../services/reminderService.js';

const r = Router();

r.get('/webhook', verify);
r.post('/webhook', json({ limit: '5mb', inflate: false, verify: verifyMetaBody }), requireMetaSignature, webhook);
r.get('/messages', auth, messages);
r.get('/events', auth, stream);
r.post('/reply', auth, json({limit:'32kb'}), reply);

// Run reminders for one eligible customer only.
// Requires a valid login token.
r.post('/reminders/test/:customerId', auth, async (req, res) => {
  try {
    const { customerId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(customerId)) {
      return res.status(400).json({
        message: 'Invalid customer ID',
      });
    }

    const result = await runReminders({ customerId });

    return res.json({
      message: 'Reminder test completed',
      ...result,
    });
  } catch (error) {
    console.error('Reminder test failed:', error.message);

    return res.status(500).json({
      message: 'Reminder test failed',
    });
  }
});

export default r;
