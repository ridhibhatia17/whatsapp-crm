
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true
    },
    serviceDateAnchor: {
      type: Date,
      required: true
    },
    reminderNumber: {
      type: Number,
      required: true,
      min: 1
    },
    dueAt: {
      type: Date,
      required: true
    },
    status: {
      type: String,
      enum: ['PROCESSING', 'SENT', 'FAILED'],
      default: 'PROCESSING'
    },
    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message'
    },
    error: String
  },
  { timestamps: true }
);

// A customer can have only one record for a given service cycle
// and reminder number.
schema.index(
  { customer: 1, serviceDateAnchor: 1, reminderNumber: 1 },
  { unique: true }
);

export default mongoose.model('Reminder', schema);
