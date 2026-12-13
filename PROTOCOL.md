# Prospective pressure-solve diagnostic

No study outputs have been scored. Commit this protocol and cohort, then commit runner and an independently structured checker before the first scored run. Preserve first outputs and failures before interpreting them. No tuning after looking at results.

## Question and contribution

For authored positive-density periodic snapshots of the 1D entropic-pressure equation, how accurate are two Gauss–Seidel sweeps, and can a residual stopping bound make inner-solve accuracy visible? The paper's 1D baseline uses direct elimination; its 2D examples generally use one warm-started GS sweep, not the two-sweep 1D control here. This study is an extension diagnostic, not a direct reproduction or a refutation of those examples.

## Fixed cohort

192 snapshots on [0,1), cell centers x_i=(i+1/2)/N: N in {64,128}; kappa=alpha/h² in {1,5,20,100}; density contrast parameter C in {1,2,10,100}; velocity shapes {sin(2pi x),sin(8pi x),sin(2pi x)+0.2 sin(16pi x)}; phase phi in {0,pi/4}. Define z=2pi x+phi, rho=exp(log(C)*(1+sin(z))/2). Velocity shapes use z,4z,z+8z respectively (the last means sin(z)+0.2sin(8z), not sin(9z)). Explicit cohort JSON is authoritative. These are analytic authored fields, not states sampled from an evolved Euler solution. The sampled density ratio is reported rather than assumed equal to C.

A matched previous snapshot replaces phi with phi−2pi*(h/4) in both density and velocity, preserving other parameters. Its direct pressure solution is the warm start. This is a prescribed spatial shift, not a physical time step or measured production warm-start quality.

## Discretization

Use the inspected author code's periodic nearest-neighbor stencil: w_i=1/rho_i; edge e_i=2*kappa/(rho_i+rho_(i+1)); A_ii=w_i+e_(i−1)+e_i, A_i,i+1=−e_i, A_i,i−1=−e_(i−1). RHS b_i=2 alpha*((u_(i+1)−u_(i−1))/(2h))². All indices periodic. No density clipping, filtering or changes of alpha.

## Five fixed arms

1. Direct cyclic tridiagonal solve (reference, own implementation).
2. Exactly two forward lexicographic GS sweeps from zero.
3. Exactly two identical GS sweeps from the previous snapshot's direct solution.
4. GS from zero, stopping when the residual bound below is ≤1e−6, or after 4096 sweeps.
5. Same residual stopping from the matched warm start.

For adaptive arms, inspect the residual at sweep zero and after each full sweep. Save the stopping count, final field, achieved bound, status and checkpoint history at zero, one, two, powers of two and the final sweep. Cap failure remains censored; no direct-solve fallback hidden as success. A sweep costs N scalar coordinate updates; residual evaluation cost is reported separately, not free. No wall-clock speedup claim.

## Bound and measurements

The strictly diagonally dominant M-matrix has positive row sum w_i. A maximum-principle argument gives ||Sigma−Sigma_hat||_infinity ≤ ||b−A Sigma_hat||_infinity/min_i w_i in exact arithmetic. For a central derivative, the corresponding pressure-gradient error is bounded by that pressure bound/h. This is a discretization-level exact-arithmetic bound evaluated in floating point, not an interval-arithmetic certificate and not a PDE discretization-error or stability bound.

Primary: paired difference (adaptive-warm minus two-sweep-warm) in max pressure error versus the direct reference, divided by max(1,||reference||inf), mean over all192. Report all wins/ties/losses with 1e−12 comparison tolerance. Also report absolute errors, bound, tolerance passes, sweep count/cap status, gradient errors, density ratio, and costs for every arm. Complete authored finite census: no sampling confidence interval or population/generalization claim.

Controls: constant velocity yields zero RHS and zero pressure; constant density plus one Fourier mode has the discrete constant-plus-double-frequency analytic pressure solution; independently assemble dense A and solve via NumPy; check symmetry, positive row sums, nonpositive off-diagonals, periodic entries, final residual, exact-solve residual and observed error≤bound allowing floating-point slack1e−10*max(1,||reference||inf). The independent checker must not import the runner. Check all192 current and matched previous reference fields, not just a selected plot.

## Scope

Not a full Euler solver, evolved-flow reproduction, multidimensional rotational-flow test, new theorem, or benchmark against state-of-the-art shock capturing. A positive result supports an inner-solve review tool only. A negative or censored result stays visible. Julia is absent from PATH and the author artifact has not been executed.
