
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    metaId: String,
    reviewStatus: String,
    // Unique internal template name used by the CRM
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },

    // Template purpose
    category: {
      type: String,
      enum: ['SERVICE', 'MARKETING', 'UTILITY'],
      required: true
    },

    // Local preview text using named variables, e.g. {{name}}
    body: {
      type: String,
      required: true,
      trim: true
    },

    // Exact approved template name from Meta WhatsApp Manager
    metaTemplateName: {
      type: String,
      required: true,
      trim: true
    },

    // Exact language code approved by Meta, e.g. en_US
    language: {
      type: String,
      required: true,
      default: 'en',
      trim: true
    },

    // Ordered customer fields corresponding to Meta body variables:
    // {{1}}, {{2}}, {{3}}, etc.
    metaParameters: {
      type: [String],
      default: [],
      validate: {
        validator: (parameters) =>
          parameters.every((parameter) =>
            [
              'name',
              'phone',
              'vehicleModel',
              'registrationNumber',
              'serviceDate'
            ].includes(parameter)
          ),
        message: 'Unsupported template parameter'
      }
    },

    active: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model('Template', schema);
