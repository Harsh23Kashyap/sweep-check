import json
import math
from pathlib import Path
import sys


def fields(case, previous=False):
    n=case['n'];h=1/n
    phase=case['phase_pi_over_4']*math.pi/4-(math.pi/(2*n) if previous else 0)
    z=[2*math.pi*(i+.5)/n+phase for i in range(n)]
    rho=[math.exp(math.log(case['density_contrast_parameter'])*(1+math.sin(t))/2) for t in z]
    kind=case['velocity']
    u=[math.sin(t) if kind=='sine1' else math.sin(4*t) if kind=='sine4' else math.sin(t)+.2*math.sin(8*t) for t in z]
    edges=[2*case['kappa']/(rho[i]+rho[(i+1)%n]) for i in range(n)]
    w=[1/r for r in rho]
    diag=[w[i]+edges[i-1]+edges[i] for i in range(n)]
    b=[2*case['kappa']*h*h*((u[(i+1)%n]-u[i-1])/(2*h))**2 for i in range(n)]
    return rho,u,w,edges,diag,b


def thomas(diag, off, rhs):
    d=diag.copy();r=rhs.copy()
    for i in range(1,len(d)):
        q=off[i-1]/d[i-1];d[i]-=q*off[i-1];r[i]-=q*r[i-1]
    x=[0.]*len(d);x[-1]=r[-1]/d[-1]
    for i in range(len(d)-2,-1,-1):x[i]=(r[i]-off[i]*x[i+1])/d[i]
    return x


def direct(diag, edges, rhs):
    gamma=-diag[0];corner=-edges[-1]
    d=diag.copy();d[0]-=gamma;d[-1]-=corner*corner/gamma
    off=[-v for v in edges[:-1]]
    x=thomas(d,off,rhs);u=[0.]*len(d);u[0]=gamma;u[-1]=corner
    z=thomas(d,off,u)
    factor=(x[0]+corner*x[-1]/gamma)/(1+z[0]+corner*z[-1]/gamma)
    return [a-factor*b for a,b in zip(x,z)]


def residual(x, d, e, b):
    n=len(x)
    return max(abs(b[i]-d[i]*x[i]+e[i-1]*x[i-1]+e[i]*x[(i+1)%n]) for i in range(n))


def sweep(x,d,e,b):
    n=len(x)
    for i in range(n):x[i]=(b[i]+e[i-1]*x[i-1]+e[i]*x[(i+1)%n])/d[i]


def iterate(initial,d,e,b,w,adaptive,tolerance,cap):
    x=initial.copy();history=[];previous=None
    limit=cap if adaptive else 2
    for k in range(limit+1):
        norm=residual(x,d,e,b);bound=norm/min(w)
        stop=(adaptive and bound<=tolerance) or k==limit
        if k in [0,1,2] or k and k&(k-1)==0 or stop:
            history.append({'sweep':k,'residual_inf':norm,'pressure_error_bound':bound})
        if stop:
            return {'pressure':x,'sweeps':k,'coordinate_updates':k*len(x),'residual_evaluations':k+1,'pressure_error_bound':bound,'residual_inf':norm,'tolerance_met':bound<=tolerance,'censored':adaptive and bound>tolerance,'previous_pressure':previous,'history':history}
        previous=x.copy();sweep(x,d,e,b)


def run(destination):
    if destination.exists():raise SystemExit('Destination exists; refusing to overwrite first outputs')
    cohort=json.loads(Path('inputs/cohort.json').read_text());rows=[]
    for case in cohort['snapshots']:
        rho,u,w,e,d,b=fields(case)
        pr,pu,pw,pe,pd,pb=fields(case,True)
        reference=direct(d,e,b);warm=direct(pd,pe,pb)
        arms={}
        for label,initial,adaptive in [('two-zero',[0.]*case['n'],False),('two-warm',warm,False),('adaptive-zero',[0.]*case['n'],True),('adaptive-warm',warm,True)]:
            arms[label]=iterate(initial,d,e,b,w,adaptive,cohort['absolute_pressure_tolerance'],cohort['max_sweeps'])
        norm=residual(reference,d,e,b)
        arms['direct']={'pressure':reference,'sweeps':None,'coordinate_updates':None,'residual_evaluations':1,'pressure_error_bound':norm/min(w),'residual_inf':norm,'tolerance_met':norm/min(w)<=cohort['absolute_pressure_tolerance'],'censored':False,'previous_pressure':None,'history':[]}
        for a in arms.values():
            err=[v-r for v,r in zip(a['pressure'],reference)]
            a['pressure_error_inf']=max(map(abs,err))
            a['normalized_error']=a['pressure_error_inf']/max(1,max(map(abs,reference)))
            a['gradient_error_inf']=max(abs((err[(i+1)%case['n']]-err[i-1])*case['n']/2) for i in range(case['n']))
            a['gradient_error_bound']=a['pressure_error_bound']*case['n']
        rows.append({'case':case,'rho':rho,'velocity':u,'rhs':b,'reference':reference,'warm_start':warm,'sampled_density_ratio':max(rho)/min(rho),'arms':arms})
        if len(rows)%16==0:print(f'Computed {len(rows)}/{len(cohort["snapshots"])} snapshots',flush=True)
    delta=[r['arms']['adaptive-warm']['normalized_error']-r['arms']['two-warm']['normalized_error'] for r in rows]
    summary={'snapshots':len(rows),'arm_records':len(rows)*5,'primary_mean_normalized_error_delta':sum(delta)/len(delta),'better':sum(v< -1e-12 for v in delta),'ties':sum(abs(v)<=1e-12 for v in delta),'worse':sum(v>1e-12 for v in delta),'sampling_ci':None,'by_arm':{}}
    for arm in rows[0]['arms']:
        values=[r['arms'][arm] for r in rows]
        summary['by_arm'][arm]={'tolerance_met':sum(v['tolerance_met'] for v in values),'censored':sum(v['censored'] for v in values),'max_error':max(v['pressure_error_inf'] for v in values),'max_sweeps':max((v['sweeps'] or 0) for v in values),'mean_coordinate_updates':None if arm=='direct' else sum(v['coordinate_updates'] for v in values)/len(values)}
    destination.mkdir(parents=True)
    for name,obj in [('records',rows),('summary',summary)]:
        (destination/f'{name}.json').write_text(json.dumps(obj,indent=2,allow_nan=False)+'\n')
    print('Terminal: full cohort written',flush=True)


if __name__=='__main__':run(Path(sys.argv[1] if len(sys.argv)>1 else 'results/first'))
