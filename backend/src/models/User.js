import mongoose from 'mongoose';
const schema = new mongoose.Schema({name:String,email:{type:String,unique:true,lowercase:true},passwordHash:String,role:{type:String,default:'admin'}},{timestamps:true});
export default mongoose.model('User',schema);
