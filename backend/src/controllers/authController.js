import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function login(req,res) {
  const {email,password}=req.body || {};
  const deny=()=>res.status(401).json({message:'Invalid credentials'});
  if(typeof email!=='string'||typeof password!=='string'||email.length>254||!password) return deny();
  const u=await User.findOne({email:email.trim().toLowerCase()});
  if(!u||!(await bcrypt.compare(password,u.passwordHash))) return deny();
  const token=jwt.sign({id:u._id,email:u.email,role:u.role},process.env.JWT_SECRET,{expiresIn:'12h'});
  res.json({token,user:{id:u._id,name:u.name,email:u.email,role:u.role}});
}
