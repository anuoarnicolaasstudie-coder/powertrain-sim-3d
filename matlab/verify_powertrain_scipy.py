"""Independent 8th-order Dormand-Prince (DOP853) ODE cross-verification against solver.ts."""
from __future__ import annotations

import json
import math
import numpy as np
from scipy.integrate import solve_ivp

G = 9.81
RHO = 1.225
ATM_PA = 101325.0
STEFAN_BOLTZMANN = 5.670374e-8


def integrate_launch(spec: dict, is_ice: bool, t_end: float) -> tuple[float, float]:
    i_tot = spec["ig"] * spec["if"]
    m_eq = (
        spec["mass"]
        + spec["iw"] / (spec["rw"] ** 2)
        + (spec["ie"] * (i_tot ** 2) * spec["eta"]) / (spec["rw"] ** 2)
    )
    rpm_pts = np.array(spec["rpm_pts"], dtype=np.float64)
    trq_pts = np.array(spec["trq_pts"], dtype=np.float64)

    def rhs(_t: float, y: np.ndarray) -> list[float]:
        v = max(0.0, float(y[0]))
        rpm_kin = ((v / spec["rw"]) * i_tot) * 60.0 / (2.0 * math.pi)
        rpm = spec["idle_rpm"] if (is_ice and rpm_kin < spec["idle_rpm"]) else rpm_kin
        if rpm >= spec["redline_rpm"]:
            te = 0.0
        elif rpm > spec["redline_rpm"] - 50.0:
            te = float(np.interp(rpm, rpm_pts, trq_pts)) * ((spec["redline_rpm"] - rpm) / 50.0)
        else:
            te = float(np.interp(rpm, rpm_pts, trq_pts))
        ft_raw = (te * i_tot * spec["eta"]) / spec["rw"]
        fz_static = (1.0 - spec["wf"]) * spec["mass"] * G
        a_est = ft_raw / m_eq
        for _ in range(6):
            fz_drive = min(spec["mass"] * G, max(0.0, fz_static + (spec["mass"] * a_est * spec["h_cg"]) / spec["L"]))
            ft = min(ft_raw, spec["mu"] * fz_drive)
            fres = spec["crr"] * spec["mass"] * G + 0.5 * RHO * spec["cd"] * spec["A"] * (v ** 2)
            a_est = (ft - fres) / m_eq
        return [a_est]

    sol = solve_ivp(rhs, (0.0, t_end), [0.0], method="DOP853", rtol=1e-8, atol=1e-10)
    return float(m_eq), float(sol.y[0, -1])


def integrate_turbo_spool(engine_rpm: float, throttle: float, boost_max_pa: float, t_end: float) -> dict:
    omega_idle = 2.0 * math.pi * 15000.0 / 60.0
    omega_rated = 2.0 * math.pi * 155000.0 / 60.0
    rpm_frac = min(1.35, max(0.0, (engine_rpm - 650.0) / 2350.0))
    target_frac = min(1.0, rpm_frac * (throttle ** 0.85))
    omega_target = omega_idle + (omega_rated - omega_idle) * math.sqrt(target_frac)

    def rhs(_t: float, y: np.ndarray) -> list[float]:
        omega = float(y[0])
        tau = (0.85 - 0.45 * min(1.0, engine_rpm / 5000.0)) if omega < omega_target else 0.22
        return [(omega_target - omega) / tau]

    sol = solve_ivp(rhs, (0.0, t_end), [omega_idle], method="DOP853", rtol=1e-8, atol=1e-10)
    omega = float(sol.y[0, -1])
    rpm = omega * 60.0 / (2.0 * math.pi)
    speed_ratio = min(1.15, max(0.0, (omega - omega_idle) / (omega_rated - omega_idle)))
    boost_pa = min(boost_max_pa, boost_max_pa * (speed_ratio ** 2))
    pr = (ATM_PA + boost_pa) / ATM_PA
    t_amb_k = 295.15
    t_comp_k = t_amb_k * (1.0 + ((pr ** (0.4 / 1.4)) - 1.0) / 0.74)
    t_charge_c = (t_comp_k - 0.72 * (t_comp_k - t_amb_k)) - 273.15
    return {"rpm": rpm, "boost_pa": boost_pa, "charge_temp_c": t_charge_c}


def integrate_hard_brake_thermal(spec: dict, v0: float, t_end: float) -> tuple[float, float]:
    i_tot = 1.21 * spec["if"]
    m_eq = (
        spec["mass"]
        + spec["iw"] / (spec["rw"] ** 2)
        + (spec["ie"] * (i_tot ** 2) * spec["eta"]) / (spec["rw"] ** 2)
    )
    f_hyd = spec["mu"] * spec["mass"] * G
    t_amb_c = 25.0

    def rhs(_t: float, y: np.ndarray) -> list[float]:
        v = max(0.0, float(y[0]))
        t_c = float(y[1])
        rpm_kin = ((v / spec["rw"]) * i_tot) * 60.0 / (2.0 * math.pi)
        rpm = max(spec["idle_rpm"], rpm_kin)
        rpm_scale = 0.25 + 0.75 * min(1.0, rpm / spec["redline_rpm"])
        t_eb = 28.0 * rpm_scale
        f_eb = (t_eb * i_tot * spec["eta"]) / spec["rw"]
        f_res = spec["crr"] * spec["mass"] * G + 0.5 * RHO * spec["cd"] * spec["A"] * (v ** 2)
        dv_dt = (-f_eb - f_hyd - f_res) / m_eq
        p_hyd = f_hyd * v
        p_conv = (18.0 + 3.2 * v) * 0.14 * max(0.0, t_c - t_amb_c)
        p_rad = 0.65 * STEFAN_BOLTZMANN * 0.095 * (((t_c + 273.15) ** 4) - ((t_amb_c + 273.15) ** 4))
        dt_dt = (0.34 * p_hyd - p_conv - p_rad) / 1550.0
        return [dv_dt, dt_dt]

    sol = solve_ivp(rhs, (0.0, t_end), [v0, t_amb_c], method="DOP853", rtol=1e-8, atol=1e-10)
    return float(sol.y[0, -1]), float(sol.y[1, -1])


ice_spec = {
    "mass": 1400.0, "rw": 0.315, "cd": 0.30, "A": 2.25, "crr": 0.012, "eta": 0.88,
    "ig": 3.62, "if": 4.10, "idle_rpm": 800.0, "redline_rpm": 6800.0, "mu": 0.95,
    "L": 2.65, "h_cg": 0.52, "wf": 0.52, "iw": 3.2, "ie": 0.18,
    "rpm_pts": [800, 1500, 2500, 3500, 4500, 5500, 6200, 6800],
    "trq_pts": [120, 155, 178, 192, 202, 195, 185, 170],
}
ev_spec = {
    "mass": 1750.0, "rw": 0.33, "cd": 0.24, "A": 2.35, "crr": 0.010, "eta": 0.94,
    "ig": 1.0, "if": 9.00, "idle_rpm": 0.0, "redline_rpm": 14000.0, "mu": 0.95,
    "L": 2.78, "h_cg": 0.48, "wf": 0.50, "iw": 3.2, "ie": 0.06,
    "rpm_pts": [0, 2000, 4620, 6000, 8000, 10000, 12000, 14000],
    "trq_pts": [310, 310, 310, 239, 179, 143, 119, 102],
}

ice_meq, ice_v3 = integrate_launch(ice_spec, True, 3.0)
ev_meq, ev_v4 = integrate_launch(ev_spec, False, 4.0)
turbo_05 = integrate_turbo_spool(4500.0, 1.0, 140000.0, 0.5)
turbo_20 = integrate_turbo_spool(4500.0, 1.0, 140000.0, 2.0)
brake_v4, brake_t4 = integrate_hard_brake_thermal(ice_spec, 50.0, 4.0)

# Suspension squat / dive check on ice_spec
omega_n = 2.0 * math.pi * 1.35
k_f = 0.52 * 1400.0 * (omega_n ** 2)
k_r = 0.48 * 1400.0 * (omega_n ** 2)
dfz_pos = (1400.0 * 5.0 * 0.52) / 2.65
dfz_neg = (1400.0 * -9.0 * 0.52) / 2.65
pitch_squat = math.atan2((dfz_pos / k_r) - (-dfz_pos / k_f), 2.65)
pitch_dive = math.atan2((dfz_neg / k_r) - (-dfz_neg / k_f), 2.65)

bore = 0.086
stroke = 0.086
r_c = stroke / 2.0
L_rod = 0.144
m_rec = 0.54
omega = 2.0 * math.pi * 4500.0 / 60.0
vd = 4.0 * (math.pi / 4.0) * (bore ** 2) * stroke
bmep_4500 = 4.0 * math.pi * 202.0 / vd
th = np.linspace(0.0, 2.0 * math.pi, 720)
phases = [0.0, math.pi, math.pi, 0.0]
f1 = sum(m_rec * r_c * (omega ** 2) * np.cos(th + p) for p in phases)
f2 = sum(m_rec * r_c * (omega ** 2) * (r_c / L_rod) * np.cos(2.0 * (th + p)) for p in phases)

out = {
    "ice_m_eq": round(ice_meq, 6),
    "ice_v_3s": round(ice_v3, 6),
    "ev_m_eq": round(ev_meq, 6),
    "ev_v_4s": round(ev_v4, 6),
    "ice_vd_m3": round(vd, 9),
    "bmep_pa_4500": round(bmep_4500, 2),
    "i4_primary_max_n": float(np.max(np.abs(f1))),
    "i4_secondary_max_n": round(float(np.max(np.abs(f2))), 4),
    "turbo_rpm_0_5s": round(turbo_05["rpm"], 2),
    "turbo_boost_pa_0_5s": round(turbo_05["boost_pa"], 2),
    "turbo_rpm_2s": round(turbo_20["rpm"], 2),
    "turbo_boost_pa_2s": round(turbo_20["boost_pa"], 2),
    "turbo_charge_temp_c_2s": round(turbo_20["charge_temp_c"], 3),
    "brake_v_4s": round(brake_v4, 6),
    "brake_disc_temp_c_4s": round(brake_t4, 3),
    "squat_pitch_rad_5ms2": round(pitch_squat, 6),
    "dive_pitch_rad_neg9ms2": round(pitch_dive, 6),
}
print("SCIPY_DOP853_JSON:" + json.dumps(out))
