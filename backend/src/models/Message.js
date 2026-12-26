import mongoose from 'mongoose';
const schema = new mongoose.Schema({customer:{type:mongoose.Schema.Types.ObjectId,ref:'Customer'},campaign:{type:mongoose.Schema.Types.ObjectId,ref:'Campaign'},template:{type:mongoose.Schema.Types.ObjectId,ref:'Template'},direction:{type:String,enum:['OUTBOUND','INBOUND'],default:'OUTBOUND'},status:{type:String,enum:['QUEUED','SENT','DELIVERED','READ','FAILED','RECEIVED'],default:'QUEUED'},to:String,body:String,providerMessageId:String,error:String,metadata:Object},{timestamps:true});
schema.index({providerMessageId:1});
export default mongoose.model('Message',schema);
