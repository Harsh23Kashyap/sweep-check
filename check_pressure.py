import json
import math
from pathlib import Path
import sys
import numpy as np


def assemble(case, previous=False, constant_velocity=False):
    n=case['n'];h=1/n;phase=case['phase_pi_over_4']*np.pi/4
    if previous:phase-=2*np.pi/(4*n)
    z=2*np.pi*(np.arange(n)+.5)/n+phase
    rho=np.exp(np.log(case['density_contrast_parameter'])*(1+np.sin(z))/2)
    shape=case['velocity']
    u=np.ones(n) if constant_velocity else np.sin(z) if shape=='sine1' else np.sin(4*z) if shape=='sine4' else np.sin(z)+.2*np.sin(8*z)
    A=np.diag(1/rho)
    for i in range(n):
        j=(i+1)%n;weight=2*case['kappa']/(rho[i]+rho[j])
        A[i,i]+=weight;A[j,j]+=weight;A[i,j]-=weight;A[j,i]-=weight
    derivative=(np.roll(u,-1)-np.roll(u,1))/(2*h)
    b=2*case['kappa']*h*h*derivative**2
    return A,b,rho,u,z


def close(a,b,scale=1):
    assert np.max(np.abs(np.asarray(a)-np.asarray(b)))<=1e-9*max(1,scale),(np.max(np.abs(np.asarray(a)-np.asarray(b))),scale)


def check(folder):
    cohort=json.loads(Path('inputs/cohort.json').read_text())
    rows=json.loads((folder/'records.json').read_text());summary=json.loads((folder/'summary.json').read_text())
    assert len(rows)==len(cohort['snapshots'])==192
    counters={'current_dense_references':0,'previous_dense_references':0,'arm_checks':0,'recurrence_endpoints':0,'history_checks':0,'constant_velocity_controls':0,'fourier_controls':0}
    deltas=[]
    for row,case in zip(rows,cohort['snapshots']):
        assert row['case']==case
        A,b,rho,u,z=assemble(case);P,q,*_=assemble(case,True)
        ref=np.linalg.solve(A,b);warm=np.linalg.solve(P,q)
        norm=max(1,np.max(np.abs(ref)));slack=1e-10*norm
        close(A,A.T);assert np.all(np.diag(A)>0)
        off=A-np.diag(np.diag(A));assert np.all(off<=0)
        close(A.sum(axis=1),1/rho);assert np.all(A.sum(axis=1)>0)
        close(row['reference'],ref,norm);close(row['warm_start'],warm,max(1,np.max(np.abs(warm))))
        close(row['rho'],rho);close(row['velocity'],u);close(row['rhs'],b,max(1,np.max(b)))
        close(row['sampled_density_ratio'],rho.max()/rho.min(),rho.max()/rho.min())
        counters['current_dense_references']+=1;counters['previous_dense_references']+=1
        # Dense stationary-iteration form differs from the runner's sparse in-place loop.
        lower=np.tril(A);G=np.linalg.solve(lower,-np.triu(A,1));cache={}
        def at(k,initial):
            if k not in cache:cache[k]=np.linalg.matrix_power(G,k)
            return ref+cache[k]@(initial-ref)
        for label,a in row['arms'].items():
            x=np.asarray(a['pressure']);res=float(np.max(np.abs(b-A@x)))
            bound=res*float(rho.max());err=float(np.max(np.abs(x-ref)))
            grad=float(np.max(np.abs((np.roll(x-ref,-1)-np.roll(x-ref,1))*case['n']/2)))
            close(a['residual_inf'],res,norm);close(a['pressure_error_bound'],bound,norm)
            close(a['pressure_error_inf'],err,norm);close(a['normalized_error'],err/norm)
            close(a['gradient_error_inf'],grad,norm*case['n'])
            assert err<=a['pressure_error_bound']+slack
            assert grad<=a['gradient_error_bound']+slack*case['n']
            assert a['tolerance_met']==(a['pressure_error_bound']<=cohort['absolute_pressure_tolerance'])
            if label=='direct':assert a['sweeps'] is None and not a['censored']
            else:
                k=a['sweeps'];assert 0<=k<=cohort['max_sweeps']
                initial=warm if label.endswith('warm') else np.zeros(case['n'])
                close(x,at(k,initial),norm);counters['recurrence_endpoints']+=1
                assert a['coordinate_updates']==k*case['n'] and a['residual_evaluations']==k+1
                if label.startswith('two'):assert k==2 and not a['censored']
                else:
                    assert a['censored']==(not a['tolerance_met'])
                    assert a['tolerance_met'] or k==cohort['max_sweeps']
                    if k:
                        prev=np.asarray(a['previous_pressure']);close(prev,at(k-1,initial),norm)
                        prevbound=float(np.max(np.abs(b-A@prev)))*float(rho.max())
                        assert prevbound>cohort['absolute_pressure_tolerance']-slack
                assert a['history'][0]['sweep']==0 and a['history'][-1]['sweep']==k
                for h in a['history']:
                    hx=at(h['sweep'],initial);hr=float(np.max(np.abs(b-A@hx)))
                    close(h['residual_inf'],hr,norm);close(h['pressure_error_bound'],hr*rho.max(),norm)
                    counters['history_checks']+=1
            counters['arm_checks']+=1
        deltas.append(row['arms']['adaptive-warm']['normalized_error']-row['arms']['two-warm']['normalized_error'])
        C,zero,*_=assemble(case,constant_velocity=True)
        assert np.all(zero==0) and np.all(np.linalg.solve(C,zero)==0);counters['constant_velocity_controls']+=1
        if case['density_contrast_parameter']==1 and case['velocity'] in ['sine1','sine4']:
            m=1 if case['velocity']=='sine1' else 4;n=case['n'];kappa=case['kappa'];alpha=kappa/n**2
            amp=np.sin(2*np.pi*m/n)*n;lam=1+4*kappa*np.sin(2*np.pi*m/n)**2
            analytic=alpha*amp**2*(1+np.cos(2*m*z)/lam)
            close(analytic,ref,norm);counters['fourier_controls']+=1
    close(summary['primary_mean_normalized_error_delta'],sum(deltas)/len(deltas))
    assert summary['snapshots']==192 and summary['arm_records']==960 and summary['sampling_ci'] is None
    for key,count in [('better',sum(d< -1e-12 for d in deltas)),('ties',sum(abs(d)<=1e-12 for d in deltas)),('worse',sum(d>1e-12 for d in deltas))]:assert summary[key]==count
    for arm,s in summary['by_arm'].items():
        v=[r['arms'][arm] for r in rows]
        assert s['tolerance_met']==sum(a['tolerance_met'] for a in v) and s['censored']==sum(a['censored'] for a in v)
        close(s['max_error'],max(a['pressure_error_inf'] for a in v))
        assert s['max_sweeps']==max(a['sweeps'] or 0 for a in v)
        if arm!='direct':close(s['mean_coordinate_updates'],sum(a['coordinate_updates'] for a in v)/192)
    (folder/'independent-check.json').write_text(json.dumps(counters,indent=2)+'\n')
    print(json.dumps(counters),flush=True)


if __name__=='__main__':check(Path(sys.argv[1] if len(sys.argv)>1 else 'results/first'))
