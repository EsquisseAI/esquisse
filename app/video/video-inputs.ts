// Source files stay on this device. Only hydrate entries belonging to an authenticated history item.
export type LocalInputs={id:string;media:File[];firstMissing?:boolean}
type Entry=LocalInputs & {owner:string;time:number}

async function access<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore,done:(value:T)=>void)=>void){
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('esquisse-video-inputs',1)
    req.onupgradeneeded=()=>{
      const store=req.result.createObjectStore('inputs',{keyPath:['owner','id']})
      store.createIndex('byOwner','owner')
    }
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>resolve(req.result)
  })
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction('inputs',mode)
      let result:T
      tx.oncomplete=()=>resolve(result)
      tx.onabort=()=>reject(tx.error)
      run(tx.objectStore('inputs'),value=>{result=value})
    })
  }finally{db.close()}
}

export function readInputs(owner:string){
  return access<LocalInputs[]>('readonly',(store,done)=>{
    const list=store.index('byOwner').getAll(owner,8)
    list.onsuccess=()=>done(list.result.map(({id,media,firstMissing}:Entry)=>({id,media,firstMissing})))
  })
}
export function keepInputs(owner:string,{id,media,firstMissing}:LocalInputs){
  return access<void>('readwrite',(store,done)=>{
    store.put({owner,id,media,firstMissing,time:Date.now()})
    const list=store.index('byOwner').getAll(owner)
    list.onsuccess=()=>{
      const entries:Entry[]=list.result
      for(const old of entries.sort((a,b)=>b.time-a.time).slice(8))store.delete([owner,old.id])
      done()
    }
  })
}
export function forgetInputs(owner:string,id:string){
  return access<void>('readwrite',(store,done)=>{store.delete([owner,id]);done()})
}
