import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  name:{type:String,required:true,trim:true}, phone:{type:String,required:true},
  vehicleModel:String, registrationNumber:String, purchaseDate:Date, lastServiceDate:Date, nextServiceDate:Date,
  serviceOptIn:{type:Boolean,default:false}, marketingOptIn:{type:Boolean,default:false}, optedOut:{type:Boolean,default:false},
  notes:String,
  reminderLanguage:{type:String,enum:['en','hi'],default:'en'}
},{timestamps:true});
schema.index({phone:1},{unique:true});
export default mongoose.model('Customer',schema);
