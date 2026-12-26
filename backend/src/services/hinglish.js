import Template from '../models/Template.js';

export const hinglishName = 'service_reminder_hinglish';
let checkedAt = 0;
export async function syncHinglish() {
  const template = await Template.findOne({name:hinglishName});
  if (!template?.metaId || Date.now()-checkedAt < 60000) return template;
  const env=process.env;
  if (!env.WHATSAPP_ACCESS_TOKEN || !/^\d+$/.test(template.metaId)) return template;
  checkedAt=Date.now();
  try {
    const response=await fetch('https://graph.facebook.com/'+env.WHATSAPP_API_VERSION+'/'+template.metaId+'?fields=name,status,language,category,components',{
      headers:{Authorization:'Bearer '+env.WHATSAPP_ACCESS_TOKEN},signal:AbortSignal.timeout(5000)
    });
    if(!response.ok) return template;
    const result=await response.json();
    if(result.name!==hinglishName || result.language!=='hi') return template;
    const body=result.components?.find(c=>c.type==='BODY')?.text;
    const active=result.status==='APPROVED' && result.category==='UTILITY' && body===template.body;
    const status=!active && result.status==='APPROVED'?'CHECK_REQUIRED':result.status;
    if(template.active!==active || template.reviewStatus!==status){
      template.active=active;
      template.reviewStatus=status;
      await template.save();
    }
  } catch { console.warn('Could not refresh Hinglish template approval'); }
  return template;
}
