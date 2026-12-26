import Campaign from '../models/Campaign.js'; import Template from '../models/Template.js'; import {runCampaign,getCampaignStats} from '../services/campaignService.js';
import {syncHinglish,hinglishName} from '../services/hinglish.js';
export async function templates(req,res){
  await syncHinglish();
  const filter=req.query.review==='true'?{$or:[{active:true},{name:hinglishName}]}:{active:true};
  res.json(await Template.find(filter).sort({createdAt:-1}));
}
export async function createTemplate(req,res){try{res.status(201).json(await Template.create(req.body));}catch(e){res.status(400).json({message:e.message});}}
export async function list(req,res){res.json(await Campaign.find().populate('template','name category').sort({createdAt:-1}));}
export async function create(req,res){try{const c=await Campaign.create(req.body);res.status(201).json(await c.populate('template'));}catch(e){res.status(400).json({message:e.message});}}
export async function run(req,res){try{res.json(await runCampaign(req.params.id));}catch(e){res.status(400).json({message:e.message});}}
export async function stats(req,res){res.json(await getCampaignStats(req.params.id));}
