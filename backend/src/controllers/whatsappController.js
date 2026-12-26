
import Message from '../models/Message.js';
import { refreshInbox } from '../services/inbox.js';
import Customer from '../models/Customer.js';

const STATUS_MAP = {
  sent: 'SENT',
  delivered: 'DELIVERED',
  read: 'READ',
  failed: 'FAILED',
};

// Meta verifies your callback using a GET request.
export function verify(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (!expectedToken) {
    console.error('WHATSAPP_VERIFY_TOKEN is missing');
    return res.sendStatus(500);
  }

  if (
    mode === 'subscribe' &&
    token === expectedToken &&
    challenge !== undefined
  ) {
    console.log('WhatsApp webhook verification successful');
    return res.status(200).type('text/plain').send(challenge);
  }

  console.warn('WhatsApp webhook verification failed');
  return res.sendStatus(403);
}

// Meta sends incoming messages and delivery-status updates here.
export async function webhook(req, res) {
  try {
    const body = req.body;

    if (body?.object !== 'whatsapp_business_account') {
      return res.sendStatus(404);
    }

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        if (process.env.WHATSAPP_PHONE_NUMBER_ID &&
            value.metadata?.phone_number_id !== process.env.WHATSAPP_PHONE_NUMBER_ID) continue;

        // Process message delivery-status updates.
        for (const status of value.statuses || []) {
          const mappedStatus = STATUS_MAP[status.status];

          if (!mappedStatus || !status.id) {
            continue;
          }

          const update = {
            status: mappedStatus,
            metadata: status,
          };

          if (mappedStatus === 'FAILED') {
            update.error = JSON.stringify(
              status.errors || 'WhatsApp delivery failed'
            );
          }

          await Message.findOneAndUpdate(
            { providerMessageId: status.id },
            { $set: update }
          );
        }

        // Process incoming customer messages.
        for (const incoming of value.messages || []) {
          const phone = incoming.from;
          const text =
            incoming.text?.body ||
            incoming.button?.text ||
            incoming.interactive?.button_reply?.title ||
            incoming.interactive?.list_reply?.title ||
            `[${incoming.type || 'unsupported'} message]`;

          if (!phone || !incoming.id) {
            continue;
          }

          // Avoid duplicate records when Meta retries a webhook.
          const existing = await Message.findOne({
            providerMessageId: incoming.id,
          });

          if (existing) {
            continue;
          }

          const customer = await Customer.findOne({
            phone,
          });

          await Message.create({
            customer: customer?._id,
            direction: 'INBOUND',
            status: 'RECEIVED',
            to: phone,
            body: text,
            providerMessageId: incoming.id,
            metadata: {
              messageType: incoming.type,
              timestamp: incoming.timestamp,
              contacts: value.contacts,
            },
          });

          // A STOP reply should not receive further promotional messages.
          if (
            customer &&
            /^\s*(STOP|UNSUBSCRIBE|CANCEL|END|QUIT)\s*$/i.test(text)
          ) {
            customer.optedOut = true;
            customer.marketingOptIn = false;
            await customer.save();
          }
        }
      }
    }

    refreshInbox();
    return res.sendStatus(200);
  } catch (error) {
    console.error('WhatsApp webhook processing failed:', error.message);
    return res.sendStatus(500);
  }
}

// Return recent message history for the CRM.
export async function messages(req, res) {
  try {
    const recentMessages = await Message.find()
      .populate('customer', 'name phone')
      .sort({ createdAt: -1 })
      .limit(300)
      .lean();

    return res.json(recentMessages);
  } catch (error) {
    console.error('Failed to load WhatsApp messages:', error.message);
    return res.status(500).json({
      message: 'Failed to load messages',
    });
  }
}
