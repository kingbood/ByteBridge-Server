import React from "react";
import './recovery.js';
export function RecoveryLink({report}) {
 const help=globalThis.BBRecovery, entry=help.resolve(report)
 return <> Что делать дальше, смотрите в <a href={'#bb-help-'+entry.id} style={{color:globalThis.document?.documentElement.classList.contains('dark')?'#83bcff':'#1263bb',textDecoration:'underline'}} onClick={e=>help.open(e,entry.id)}>инструкции</a>.</>
}
