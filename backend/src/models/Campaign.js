import mongoose from 'mongoose';
const schema = new mongoose.Schema({name:String,type:{type:String,enum:['SERVICE','MARKETING'],required:true},template:{type:mongoose.Schema.Types.ObjectId,ref:'Template'},filters:{vehicleModel:String},scheduledAt:Date,status:{type:String,enum:['DRAFT','SCHEDULED','RUNNING','COMPLETED','FAILED'],default:'DRAFT'},total:{type:Number,default:0},sent:{type:Number,default:0},delivered:{type:Number,default:0},read:{type:Number,default:0},failed:{type:Number,default:0}},{timestamps:true});
export default mongoose.model('Campaign',schema);
