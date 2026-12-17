// Admin SDK transaction guard used by trusted V47 write APIs.
// A school lock is read inside the same transaction as every write. Firestore
// retries if Delete changes the school lock after this read, then the retry
// observes the freeze and refuses the write.
import {validateSchoolId} from '../../v47/school-paths.mjs';

export function createV47SchoolWriteFreezeFirestore(firestore,schoolId){
 validateSchoolId(schoolId);
 if(typeof firestore?.runTransaction!=='function'||typeof firestore?.doc!=='function')throw new TypeError('Admin Firestore transaction required');
 return new Proxy(firestore,{
  get(target,property){
   if(property==='runTransaction')return (callback,options)=>target.runTransaction(async transaction=>{
    const schoolRef=target.doc('schools/'+schoolId),school=await transaction.get(schoolRef),data=school.data();
    if(!school.exists||data?.id!==schoolId||data.active!==true||data.academicWriteFrozen===true)throw Error('School academic writes are frozen');
    const guardedTransaction=new Proxy(transaction,{
     get(tx,method){
      const value=Reflect.get(tx,method,tx);
      if(['create','set','update','delete'].includes(String(method)))return (...args)=>{
       if(data.academicWriteFrozen===true)throw Error('School academic writes are frozen');
       return value.apply(tx,args);
      };
      return typeof value==='function'?value.bind(tx):value;
     }
    });
    return callback(guardedTransaction);
   },options);
   if(property==='batch')return ()=>{throw Error('Guarded V47 writes must use a transaction with a school lock read')};
   const value=Reflect.get(target,property,target);
   return typeof value==='function'?value.bind(target):value;
  }
 });
}
