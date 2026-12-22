import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../app/tester-profile.js',import.meta.url),'utf8')
const {validStorageEvidence:valid}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const good={
 diskReadVersion:2,diskSectorBytes:512,diskQueueDepth:1,smartBinding:2,smartSource:1,smartSamples:300,readErrors:0,mediaErrors:0,
 disk4kErrors:0,disk4kOps:1024,disk4kSec:16,disk4kIOPS:256,disk4kMiBs:1,disk4kMaxMs:49,
 disk4kP50Ms:1,disk4kP95Ms:5,disk4kP99Ms:9,diskStartC:28,diskEndC:32,diskPeakC:33,stopC:48,
 readIoSec:150,readSec:300,readOps:16000,readAreas:16,readOver50Ms:3,readOver1000Ms:0,slowReads:2,readP99Ms:10,readP999Ms:15,readMaxMs:300
}
for(let i=0;i<16;i++){good['area'+i+'Ops']=1000;good['area'+i+'MaxMs']=i===3?300:10}
for(const kind of ['ssd','hdd']){
 const report={kind,model:'Testing',seconds:kind==='ssd'?300:900,level:1,state:'completed',peaks:{temp:33},values:good}
 test(kind+' read evidence',()=>{
  assert.equal(valid(report),true)
  for(const [key,value] of Object.entries({diskReadVersion:3,smartBinding:0,smartSamples:1,disk4kErrors:1,disk4kOps:0,disk4kP99Ms:99,
     disk4kIOPS:1,area3MaxMs:200,area2Ops:1001,readAreas:15,readIoSec:299,readP999Ms:11e3,readOver1000Ms:7,sataCrcRawDelta:1,
     windowsPredictFailure:1,fileCheckedMiB:64,diskPeakC:34,readErrors:1,disk4kActive:1})){
    assert.equal(valid({...report,values:{...good,[key]:value}}),false,key)
  }
  for(const key of ['diskReadVersion','area0Ops','smartBinding','disk4kMaxMs','disk4kP99Ms']){
   const values={...good};delete values[key]
   assert.equal(valid({...report,values}),false,key)
  }
  assert.equal(valid({...report,values:{smartSamples:2}}),true)
  assert.equal(valid({...report,facts:{"HealthStatus Windows":"2"}}),false)
  const nvme={...report,facts:{"Интерфейс":"BusTypeNvme"},values:{...good,smartSource:3,criticalWarning:0,availableSpare:94,spareThreshold:10,percentageUsed:5}}
  assert.equal(valid(nvme),kind==="ssd")
  for(const delta of [{smartSource:1},{criticalWarning:1},{availableSpare:10},{percentageUsed:100}]){
    assert.equal(valid({...nvme,values:{...nvme.values,...delta}}),false)
  }
  const kingston={...report,model:'KINGSTON SA400S37120G',values:{...good,ataLifeRemainingPct:92,ataKingstonE7:1}}
  assert.equal(valid(kingston),kind==='ssd')
  assert.equal(valid({...kingston,model:'Other'}),false)
  assert.equal(valid({...kingston,facts:{'Интерфейс':'BusTypeNvme'}}),false)
  for(const delta of [{smartSource:3},{ataLifeRemainingPct:0},{percentageUsed:80}])
    assert.equal(valid({...kingston,values:{...kingston.values,...delta}}),false)
 })
}
