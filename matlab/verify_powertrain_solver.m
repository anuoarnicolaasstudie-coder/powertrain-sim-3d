% Independent MATLAB R2026a cross-verification for powertrain-sim-3d SI physics
g = 9.81;
rho = 1.225;

% --- 1. ICE 2.0L NA (Gear 1, WOT, flat road, 0..5 s via ode45) ---
ice.mass = 1400;
ice.rw = 0.315;
ice.Cd = 0.30;
ice.A = 2.25;
ice.Crr = 0.012;
ice.eta = 0.88;
ice.i_tot = 3.62 * 4.10;
ice.idle_rpm = 800;
ice.redline_rpm = 6800;
ice.mu = 0.95;
ice.L = 2.65;
ice.h_cg = 0.52;
ice.wf = 0.52;
ice.m_eq = ice.mass + 3.2 / ice.rw^2 + (0.18 * ice.i_tot^2 * ice.eta) / ice.rw^2;
ice.rpm_pts = [800 1500 2500 3500 4500 5500 6200 6800];
ice.trq_pts = [120 155 178 192 202 195 185 170];

opts = odeset('RelTol', 1e-9, 'AbsTol', 1e-11);
[t_ice, v_ice] = ode45(@(~, v) launch_ode(v, ice, true, g, rho), [0 5.0], 0.0, opts);

% --- 2. EV 150 kW Single-Speed (WOT, flat road, 0..5 s via ode45) ---
ev.mass = 1750;
ev.rw = 0.33;
ev.Cd = 0.24;
ev.A = 2.35;
ev.Crr = 0.010;
ev.eta = 0.94;
ev.i_tot = 1.0 * 9.00;
ev.idle_rpm = 0;
ev.redline_rpm = 14000;
ev.mu = 0.95;
ev.L = 2.78;
ev.h_cg = 0.48;
ev.wf = 0.50;
ev.m_eq = ev.mass + 3.2 / ev.rw^2 + (0.06 * ev.i_tot^2 * ev.eta) / ev.rw^2;
ev.rpm_pts = [0 2000 4620 6000 8000 10000 12000 14000];
ev.trq_pts = [310 310 310 239 179 143 119 102];

[t_ev, v_ev] = ode45(@(~, v) launch_ode(v, ev, false, g, rho), [0 5.0], 0.0, opts);

% --- 3. Exact Slider-Crank & BMEP Verification at 4500 RPM (202 N*m) ---
bore = 0.086;
stroke = 0.086;
r_c = stroke / 2;
L_rod = 0.144;
m_rec = 0.54;
omega = 2 * pi * 4500 / 60;
Vd = 4 * (pi / 4) * bore^2 * stroke;
bmep_pa = 4 * pi * 202.0 / Vd;
lambda = r_c / L_rod;
th = linspace(0, 2 * pi, 720);
phases = [0, pi, pi, 0];
f_primary = zeros(size(th));
f_secondary = zeros(size(th));
for p = phases
    f_primary = f_primary + m_rec * r_c * omega^2 * cos(th + p);
    f_secondary = f_secondary + m_rec * r_c * omega^2 * lambda * cos(2 * (th + p));
end

fprintf('GEMCAD_RESULT_JSON:{"ice_m_eq":%.6f,"ice_v_5s":%.6f,"ev_m_eq":%.6f,"ev_v_5s":%.6f,"ice_vd_m3":%.8f,"bmep_pa_4500":%.2f,"i4_primary_max_n":%.10e,"i4_secondary_max_n":%.4f}\n', ...
    ice.m_eq, v_ice(end), ev.m_eq, v_ev(end), Vd, bmep_pa, max(abs(f_primary)), max(abs(f_secondary)));

function dv = launch_ode(v, s, is_ice, g, rho)
    v = max(0, v);
    rpm_kin = ((v / s.rw) * s.i_tot) * 60 / (2 * pi);
    if is_ice && rpm_kin < s.idle_rpm
        rpm = s.idle_rpm;
    else
        rpm = rpm_kin;
    end
    if rpm >= s.redline_rpm
        Te = 0;
    else
        Te = interp1(s.rpm_pts, s.trq_pts, min(max(rpm, s.rpm_pts(1)), s.rpm_pts(end)), 'linear');
    end
    Ft_raw = (Te * s.i_tot * s.eta) / s.rw;
    % Iterative weight-transfer fixed point for exact ODE traction cap
    Fz_static = (1 - s.wf) * s.mass * g;
    a_est = Ft_raw / s.m_eq;
    for k = 1:5
        Fz_drive = min(s.mass * g, max(0, Fz_static + (s.mass * a_est * s.h_cg) / s.L));
        Ft = min(Ft_raw, s.mu * Fz_drive);
        Fres = s.Crr * s.mass * g + 0.5 * rho * s.Cd * s.A * v^2;
        a_est = (Ft - Fres) / s.m_eq;
    end
    dv = a_est;
end
