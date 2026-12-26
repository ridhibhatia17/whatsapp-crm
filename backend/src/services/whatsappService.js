
import axios from 'axios';
import Message from '../models/Message.js';

function getValue(key, customer) {
  switch (key) {
    case 'name':
      return customer.name || '';

    case 'phone':
      return customer.phone || '';

    case 'vehicleModel':
      return customer.vehicleModel || '';

    case 'registrationNumber':
      return customer.registrationNumber || '';

    case 'serviceDate':
      return customer.nextServiceDate
        ? new Date(customer.nextServiceDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
        : '';

    default:
      throw new Error(`Unsupported template parameter: ${key}`);
  }
}

function render(body, customer) {
  return body.replace(
    /{{\s*([^}]+)\s*}}/g,
    (_, key) => getValue(key.trim(), customer)
  );
}

export async function sendTemplate({ customer, template, campaign }) {
  if (!customer?._id || !customer.phone) {
    throw new Error('Customer ID and phone number are required');
  }

  if (!template?.active || !template.metaTemplateName) {
    throw new Error(
      'An active template with an approved Meta name is required'
    );
  }

  const mode = process.env.WHATSAPP_MODE || 'simulation';
  const body = render(template.body || '', customer);

  const msg = await Message.create({
    customer: customer._id,
    campaign: campaign?._id,
    template: template._id,
    to: customer.phone,
    body,
    status: 'QUEUED',
  });

  // Simulation mode never calls Meta.
  if (mode !== 'cloud') {
    msg.status = 'SENT';
    msg.metadata = { simulation: true };
    await msg.save();
    return msg;
  }

  try {
    const {
      WHATSAPP_ACCESS_TOKEN,
      WHATSAPP_PHONE_NUMBER_ID,
      WHATSAPP_API_VERSION,
    } = process.env;

    if (
      !WHATSAPP_ACCESS_TOKEN ||
      !WHATSAPP_PHONE_NUMBER_ID ||
      !WHATSAPP_API_VERSION
    ) {
      throw new Error(
        'WhatsApp Cloud API configuration is incomplete'
      );
    }

    const keys = template.metaParameters || [];

    const parameters = keys.map((key) => {
      const value = getValue(key, customer);

      if (value === '' || value == null) {
        throw new Error(
          `Missing value for template parameter: ${key}`
        );
      }

      return {
        type: 'text',
        text: String(value),
      };
    });

    const metaTemplate = {
      name: template.metaTemplateName,
      language: {
        code: template.language || 'en_US',
      },
    };

    if (parameters.length > 0) {
      metaTemplate.components = [
        {
          type: 'body',
          parameters,
        },
      ];
    }

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: customer.phone,
      type: 'template',
      template: metaTemplate,
    };

    const url =
      `https://graph.facebook.com/${WHATSAPP_API_VERSION}/` +
      `${WHATSAPP_PHONE_NUMBER_ID}/messages`;

    const response = await axios.post(url, payload, {
      headers: {
        Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      timeout: 20000,
    });

    msg.status = 'SENT';
    msg.providerMessageId =
      response.data?.messages?.[0]?.id;

    msg.metadata = response.data;

    await msg.save();

    console.log('WhatsApp API accepted message:', {
      messageId: msg._id.toString(),
      providerMessageId: msg.providerMessageId,
      status: response.status,
    });

    return msg;
  } catch (error) {
    const status = error.response?.status;
    const metaError = error.response?.data;

    // Never log the access token or authorization headers.
    console.error('Meta WhatsApp API error:', {
      status: status || null,
      message:
        metaError?.error?.message ||
        error.message ||
        'Unknown WhatsApp API error',
      type: metaError?.error?.type || null,
      code: metaError?.error?.code ?? null,
      errorSubcode:
        metaError?.error?.error_subcode ?? null,
      fbtraceId:
        metaError?.error?.fbtrace_id || null,
    });

    msg.status = 'FAILED';
    msg.error = metaError
      ? JSON.stringify(metaError)
      : error.message;

    await msg.save();

    throw error;
  }
}

export { render };
