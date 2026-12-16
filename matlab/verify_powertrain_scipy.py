"""Independent 8th-order Dormand-Prince (DOP853) ODE cross-verification against solver.ts."""
from __future__ import annotations

import json
import math
import numpy as np
from scipy.integrate import solve_ivp

G = 9.81
RHO = 1.225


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
}
print("SCIPY_DOP853_JSON:" + json.dumps(out))
