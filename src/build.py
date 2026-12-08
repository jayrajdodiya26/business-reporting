import json
from pathlib import Path
from uuid import UUID

root=Path(__file__).resolve().parent.parent
def node(name,kind,version,xy,parameters,**more):
    return dict(id=str(UUID(int=len(nodes)+1)),name=name,type='n8n-nodes-base.'+kind,
                typeVersion=version,position=xy,parameters=parameters,**more)
nodes=[]
nodes.append(node('Report Intake','webhook',2,[0,0],
                  dict(httpMethod='POST',path='business-report',responseMode='responseNode'),
                  webhookId='818b7cfa-628b-41e3-9e2e-594f2c81e342'))
nodes.append(node('Calculate KPIs','code',2,[230,0],
                  dict(jsCode=(root/'src/kpis.js').read_text())))
nodes.append(node('Valid Report','if',2.2,[455,0],
                  dict(conditions=dict(options=dict(caseSensitive=True,typeValidation='strict',version=2),
                    conditions=[dict(id='valid-report',leftValue='={{ $json.status }}',rightValue=200,
                      operator=dict(type='number',operation='equals'))],combinator='and'))))
nodes.append(node('Generate Optional Summary','httpRequest',4.2,[700,-110],
                  dict(method='POST',url='http://provider:8080/summarize',sendBody=True,
                       specifyBody='json',jsonBody='={{ JSON.stringify($json.metrics) }}',
                       options=dict(timeout=6500)),onError='continueRegularOutput'))
nodes.append(node('Return KPIs with Summary','code',2,[930,-110],
                  dict(jsCode=(root/'src/finish.js').read_text())))
nodes.append(node('Return HTTP Response','respondToWebhook',1.4,[1160,0],
                  dict(respondWith='json',responseBody='={{ $json }}',
                       options=dict(responseCode='={{ $json.status }}'))))
def link(name):
    return [dict(node=name,type='main',index=0)]
connections={
  'Report Intake': dict(main=[link('Calculate KPIs')]),
  'Calculate KPIs': dict(main=[link('Valid Report')]),
  'Valid Report': dict(main=[link('Generate Optional Summary'),link('Return HTTP Response')]),
  'Generate Optional Summary': dict(main=[link('Return KPIs with Summary')]),
  'Return KPIs with Summary': dict(main=[link('Return HTTP Response')]),
}
workflow=dict(name='Synthetic Business Reporting',nodes=nodes,connections=connections,active=False,
              settings=dict(executionOrder='v1',saveDataErrorExecution='none',saveDataSuccessExecution='none'))
(root/'workflows/business-reporting.json').write_text(json.dumps(workflow,indent=2)+'\n')
