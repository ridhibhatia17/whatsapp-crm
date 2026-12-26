
import Customer from '../models/Customer.js';
import Template from '../models/Template.js';
import Reminder from '../models/Reminder.js';
import { sendTemplate } from './whatsappService.js';
import { syncHinglish } from './hinglish.js';

const FIRST_REMINDER_DAYS = 30;
const REPEAT_REMINDER_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;


const IST_OFFSET = 330 * 60000;

function indiaDay(date) {
  return Math.floor((date.getTime() + IST_OFFSET) / DAY_MS);
}

export function getLatestDueReminder({ purchaseDate, lastServiceDate }, now) {
  const anchor = lastServiceDate ?? purchaseDate;
  if (!anchor) return null;
  const serviceDate = new Date(anchor);
  const delay = lastServiceDate == null ? FIRST_REMINDER_DAYS : REPEAT_REMINDER_DAYS;
  const firstDay = indiaDay(serviceDate) + delay;
  const elapsed = indiaDay(now) - firstDay;
  if (!Number.isFinite(elapsed) || elapsed < 0) return null;

  // Locate the latest cycle. Only today's cycle is eligible to send.
  const repeats = Math.floor(elapsed / REPEAT_REMINDER_DAYS);
  return {
    serviceDate,
    reminderNumber: repeats + 1,
    dueAt: new Date((firstDay + repeats * REPEAT_REMINDER_DAYS) * DAY_MS - IST_OFFSET),
  };
}

export function dueToday(customer, now) {
  const day = indiaDay(now);
  if (customer.nextServiceDate) {
    if (indiaDay(new Date(customer.nextServiceDate)) !== day) return null;
    const dueAt = new Date(day * DAY_MS - IST_OFFSET);
    return {dueAt, serviceDate:dueAt, reminderNumber:1};
  }
  const due = getLatestDueReminder(customer,now);
  return due && indiaDay(due.dueAt) === day ? due : null;
}

export async function runReminders({ customerId, now = new Date() } = {}) {

  // Use the active service reminder template.
  const template = await Template.findOne({
    name: 'service_reminder_30_day',
    active: true,
  });

  if (!template) {
    throw new Error(
      'Active service_reminder_30_day template not found'
    );
  }

  const customerFilter = {
    $or: [{nextServiceDate:{$ne:null}}, { lastServiceDate: { $ne: null } }, { purchaseDate: { $ne: null } }],
    serviceOptIn: true,
    optedOut: false,
  };

  // Optional: process only one customer for manual testing.
  if (customerId) {
    customerFilter._id = customerId;
  }

  const customers = await Customer.find(customerFilter);
  const hinglish = customers.some(c=>c.reminderLanguage==='hi') ? await syncHinglish() : null;

  const result = {
    matched: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
  };

  for (const customer of customers) {
    const due = dueToday(customer, now);

    // Customer has not reached the next reminder date.
    if (!due) {
      continue;
    }

    result.matched += 1;
    const useHindi=customer.reminderLanguage==='hi';
    if(useHindi && (!hinglish?.active || hinglish.reviewStatus!=='APPROVED')){
      result.skipped++;
      continue;
    }

    const reminderFilter = {
      customer: customer._id,
      serviceDateAnchor: due.serviceDate,
      reminderNumber: due.reminderNumber,
    };

    let reminder = await Reminder.findOne({customer:customer._id,dueAt:due.dueAt});

    // Never send again for an already successful reminder.
    // PROCESSING records are skipped to avoid concurrent duplicate sends.
    if (
      reminder &&
      (['SENT', 'PROCESSING'].includes(reminder.status) || !customerId)
    ) {
      result.skipped += 1;
      continue;
    }

    // Create a processing record before sending.
    if (!reminder) {
      try {
        reminder = await Reminder.create({
          ...reminderFilter,
          dueAt: due.dueAt,
          status: 'PROCESSING',
        });
      } catch (error) {
        // Another run may have created this reminder concurrently.
        if (error.code === 11000) {
          result.skipped += 1;
          continue;
        }

        console.error(
          `Could not create reminder for ${customer._id}:`,
          error.message
        );

        result.failed += 1;
        continue;
      }
    } else {
      // A previous attempt failed, so allow another attempt.
      reminder = await Reminder.findOneAndUpdate(
        { _id:reminder._id, status: 'FAILED' },
        { $set: { status: 'PROCESSING' }, $unset: { error: 1 } },
        { new: true }
      );
      if (!reminder) {
        result.skipped += 1;
        continue;
      }
    }

    try {
      const message = await sendTemplate({
        customer: { ...customer.toObject(), nextServiceDate: due.dueAt },
        template: useHindi ? hinglish : {
          ...template.toObject(),
          body: 'Hi {{name}}, this is a reminder from Bhatia Sales, Kalka. Your {{vehicleModel}} is due for scheduled service around {{serviceDate}}. Please contact us to book your service.',
          metaParameters: ['name', 'vehicleModel', 'serviceDate'],
        },
      });

      reminder.status = 'SENT';
      reminder.message = message._id;
      reminder.error = undefined;
      await reminder.save();

      result.sent += 1;
    } catch (error) {
      reminder.status = 'FAILED';
      reminder.error = error.message;
      await reminder.save();

      result.failed += 1;

      console.error(
        `Reminder failed for customer ${customer._id}:`,
        error.message
      );
    }
  }

  return result;
}
