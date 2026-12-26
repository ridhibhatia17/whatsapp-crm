import 'dotenv/config';
import axios from 'axios';
import { createInterface } from 'node:readline/promises';

const env = process.env;
const due = new Date(Date.now()+30*86400000).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'});
const template = {
  name:'service_reminder_30_day', language:{code:'en'},
  components:[{type:'body', parameters:['Demo','Suzuki Access 125',due].map(text=>({type:'text',text}))}]
};
console.log('Bhatia Sales test sender 5342 |',template.name,'| Demo | Suzuki Access 125 |',due);
if (process.argv[2] !== '--send') {
  console.log('Preview only. No request made.');
} else {
  const terminal = createInterface({input:process.stdin,output:process.stdout});
  try {
    const to = (await terminal.question('Enter your own verified 10-digit Indian mobile number ending in 5943: ')).trim();
    if (!/^\d{6}5943$/.test(to)) throw Error('Recipient mismatch');
    if (!env.WHATSAPP_ACCESS_TOKEN || !/^v\d+\.\d+$/.test(env.WHATSAPP_API_VERSION)) throw Error('Check backend/.env');
    if (await terminal.question('Type SEND to send one real WhatsApp reminder to +91 '+to+': ') === 'SEND') {
      const response = await axios.post('https://graph.facebook.com/'+env.WHATSAPP_API_VERSION+'/1374358359094249/messages',
        {messaging_product:'whatsapp',to:'91'+to,type:'template',template},
        {headers:{Authorization:'Bearer '+env.WHATSAPP_ACCESS_TOKEN},timeout:20000,maxRedirects:0});
      console.log(response.data?.messages?.[0]?.id ? 'Meta accepted the request. Check WhatsApp for delivery.' : 'Unconfirmed. Check your phone before retrying.');
    } else console.log('Cancelled.');
  } catch (err) {
    console.error(axios.isAxiosError(err) ? 'Meta error or unconfirmed request: '+(err.response?.data?.error?.code ?? err.code) : err.message);
    process.exitCode=1;
  } finally {terminal.close();}
}
