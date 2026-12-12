#!/usr/bin/env python3
"""Ejecuta el motor completo sobre NEURO-RUTA 02 (10 participantes) e imprime un informe legible.

Uso:
    .venv/bin/python backend/run_demo.py
    .venv/bin/python backend/run_demo.py --export-dir output_demo
    .venv/bin/python backend/run_demo.py --skip-scenarios
"""

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from engine.capacity import analyze_capacity
from engine.loader import load_dataset
from engine.models import Incident, date_to_day, day_to_date, min_to_hhmm
from engine.scenarios import commit_schedule, reschedule_after_incident, run_scenario
from engine.serializer import (
    capacity_report_to_dict,
    export_schedule_csv,
    export_schedule_json,
    scenario_result_to_dict,
)
from engine.solver import solve_alternatives
from engine.validator import compare_schedules, validate_schedule


def _print_header(title: str) -> None:
    print("\n" + "=" * 88)
    print(f"  {title}")
    print("=" * 88)


def _print_participant_summary(ds, sol) -> None:
    by_p = defaultdict(list)
    for sa in sol.activities:
        by_p[sa.participant_id].append(sa)

    print(
        f"{'ID':<5} {'Tau':<4} {'D0 pref':<11} {'D0 real':<11} {'Desv':>4} "
        f"{'Act':>4} {'Días':>5} {'MaxMin/d':>9} {'Tope':>5} {'Inicio -> Fin':<25}"
    )
    print("-" * 88)
    for pid in sorted(ds.participants.keys()):
        p = ds.participants[pid]
        acts = by_p[pid]
        d0 = sol.d0_by_participant[pid]
        dev = d0 - p.d0_preferred
        by_day = defaultdict(int)
        for a in acts:
            by_day[a.day] += a.end_min - a.start_min
        max_day_min = max(by_day.values()) if by_day else 0
        first_day = min(a.day for a in acts)
        last_day = max(a.day for a in acts)
        tau_lbl = "YES" if (p.accepts_tau and p.eligible_tau) else "NO"
        print(
            f"{pid:<5} {tau_lbl:<4} {day_to_date(p.d0_preferred):<11} {day_to_date(d0):<11} "
            f"{dev:+4d} {len(acts):>4d} {len(by_day):>5d} {max_day_min:>8d}m {p.max_active_min_per_day:>4d}m "
            f"{day_to_date(first_day)} -> {day_to_date(last_day)}"
        )


def _print_participant_visit_detail(ds, sol, pid: str, visits_to_show=("S", "B")) -> None:
    d0 = sol.d0_by_participant[pid]
    print(f"\n  Detalle {pid} (D0={day_to_date(d0)}, visitas {', '.join(visits_to_show)}):")
    acts = [
        a
        for a in sol.activities
        if a.participant_id == pid and a.visit_id in visits_to_show
    ]
    acts.sort(key=lambda a: (a.day, a.start_min))
    for a in acts:
        act_name = ds.protocol.activities[a.activity_id].name
        res_str = "+".join(a.resource_ids)
        print(
            f"    {day_to_date(a.day)} {min_to_hhmm(a.start_min)}-{min_to_hhmm(a.end_min)} "
            f"| {a.visit_id:<3} {a.activity_id} ({act_name[:26]:<26}) "
            f"| Edif {a.building} | {res_str:<16} | {a.status}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Demo completa del motor NEURO-RUTA 02")
    parser.add_argument(
        "--data-dir",
        default=str(ROOT_DIR / "data/neuro_ruta_02"),
        help="Ruta a la carpeta de CSV del estudio",
    )
    parser.add_argument(
        "--export-dir",
        default=None,
        help="Si se indica, exporta agenda JSON/CSV y radar de capacidad a esta carpeta",
    )
    parser.add_argument(
        "--skip-scenarios",
        action="store_true",
        help="Omitir la ejecución de los escenarios E01–E06",
    )
    args = parser.parse_args()

    ds = load_dataset(args.data_dir)
    _print_header(
        f"1. DATASET CARGADO: {ds.protocol.study_id} v{ds.protocol.version} "
        f"(t0={day_to_date(ds.start_day)} {min_to_hhmm(ds.start_min)})"
    )
    print(
        f"  Recursos: {len(ds.resources)} | Visitas: {len(ds.protocol.visits)} | "
        f"Actividades: {len(ds.protocol.activities)} | Participantes: {len(ds.participants)} | "
        f"Slots calendario: {len(ds.calendar_slots)} | Citas iniciales: {len(ds.initial_appointments)}"
    )

    _print_header("2. COMPARATIVA DE ALTERNATIVAS (P01) — 10 PARTICIPANTES")
    profiles = ["balanced", "earliest", "minimal_disruption"]
    solutions = solve_alternatives(ds, profiles=profiles, time_limit_sec=20.0)

    print(
        f"{'Perfil':<20} {'Estado':<10} {'Tiempo':>7} {'Oblig/Vent':>11} "
        f"{'Días':>6} {'Espera+Tr':>10} {'Desv D0':>8} {'Movidas':>8}"
    )
    print("-" * 88)
    for sol in solutions:
        m = sol.metrics
        if m is not None:
            print(
                f"{sol.profile_name:<20} {sol.status:<10} {sol.solve_time_sec:>6.2f}s "
                f"{m.mandatory_in_window:>4d}/{m.total_mandatory_tasks:<6d} "
                f"{m.total_visit_days:>6d} {m.total_wait_and_transfer_min:>9d}m "
                f"{m.total_d0_deviation_days:>7d}d {m.moved_confirmed_appointments:>8d}"
            )
        else:
            print(f"{sol.profile_name:<20} {sol.status:<10} {sol.solve_time_sec:>6.2f}s  INVIABLE")

    base_sol = solutions[0]
    audit = validate_schedule(ds, base_sol.d0_by_participant, base_sol.activities)
    print(
        f"\n  Auditoría independiente (R01–R12) sobre '{base_sol.profile_name}': "
        f"is_valid={audit.is_valid} | violaciones={len(audit.violations)}"
    )

    _print_header("3. RESUMEN POR PARTICIPANTE (PERFIL 'balanced')")
    _print_participant_summary(ds, base_sol)

    _print_header("4. EJEMPLO DE AGENDA DETALLADA (CASOS CLAVE: P001, P005 y P006)")
    _print_participant_visit_detail(ds, base_sol, "P001", ("S", "B"))
    _print_participant_visit_detail(ds, base_sol, "P005", ("S",))
    _print_participant_visit_detail(ds, base_sol, "P006", ("B", "W4"))

    _print_header("5. RADAR PREVENTIVO DE CAPACIDAD Y SATURACIÓN (E09 — PET y RM)")
    cap_report = analyze_capacity(ds, solution=base_sol)
    print(
        f"  Grupos analizados: {', '.join(cap_report.groups_analyzed)} | "
        f"Semanas evaluadas: {len(cap_report.weekly_points)} | "
        f"Alertas: {len(cap_report.alerts)}"
    )
    for alert in cap_report.alerts:
        pids = ", ".join(alert.participants_at_risk)
        print(f"  [{alert.severity:<8}] {alert.message}")
        print(f"             Participantes en ventana: {pids}")

    scenario_results = {}
    if not args.skip_scenarios:
        _print_header("6. SIMULACIÓN DE ESCENARIOS DE INCIDENCIA (E01–E06)")
        for sid in sorted(ds.incidents.keys()):
            res = run_scenario(ds, sid, profiles=["balanced"], time_limit_sec=20.0)
            scenario_results[sid] = res
            sol = res.solutions[0]
            if res.is_feasible:
                diff = compare_schedules(base_sol, sol)
                print(
                    f"  [{sid}] {sol.status:<8} en {sol.solve_time_sec:>5.2f}s | "
                    f"días={sol.metrics.total_visit_days} | movidas_conf={sol.metrics.moved_confirmed_appointments} | "
                    f"cambios_vs_base={diff.moved_count} (pacientes afectados: {len(diff.affected_participants)})"
                )
            else:
                print(
                    f"  [{sid}] {sol.status:<10} en {sol.solve_time_sec:>5.2f}s | "
                    f"CAUSA: {res.infeasibility_reasons[0]}"
                )

        _print_header("7. REPROGRAMACIÓN EN VIVO SOBRE AGENDA YA CONFIRMADA (478 CITAS)")
        committed_ds = commit_schedule(ds, base_sol)

        p1_w4_a02 = next(a for a in base_sol.activities if a.task_id == "P001:W4:A02")
        inc_pat = Incident(
            scenario_id="LIVE_E10",
            trigger_at=f"{day_to_date(p1_w4_a02.day - 5)}T09:00",
            incident_type="CANCEL_APPOINTMENT",
            target_id="P001",
            date_or_period=day_to_date(p1_w4_a02.day),
            start_min=p1_w4_a02.start_min,
            end_min=p1_w4_a02.end_min,
            reference="P001:W4:A02",
            action="P001 cancela su cita W4:A02 y pide nueva fecha",
        )
        rep_pat = reschedule_after_incident(
            committed_ds, base_sol, inc_pat, profiles=["balanced"]
        )
        d_pat = rep_pat.diffs_vs_base["balanced"]
        print(
            f"  [Paciente cancela P001:W4:A02] scope={rep_pat.scope} | "
            f"t={rep_pat.solutions[0].solve_time_sec:.2f}s | "
            f"completadas_congeladas={len(rep_pat.context.completed_appointments)} | "
            f"tareas_movidas={d_pat.moved_count} | pacientes_afectados={list(d_pat.affected_participants)}"
        )

        neu_hit = next(
            a
            for a in base_sol.activities
            if a.visit_id in ("W4", "W8", "W12") and "NEU01" in a.resource_ids
        )
        inc_doc = Incident(
            scenario_id="LIVE_DOC",
            trigger_at=f"{day_to_date(neu_hit.day - 1)}T18:00",
            incident_type="BLOCK_RESOURCE",
            target_id="NEU01",
            date_or_period=day_to_date(neu_hit.day),
            start_min=480,
            end_min=840,
            reference="",
            action=f"NEU01 baja médica el {day_to_date(neu_hit.day)}",
        )
        rep_doc = reschedule_after_incident(
            committed_ds, base_sol, inc_doc, profiles=["balanced"]
        )
        d_doc = rep_doc.diffs_vs_base["balanced"]
        print(
            f"  [Médico NEU01 baja {day_to_date(neu_hit.day)}] scope={rep_doc.scope} | "
            f"t={rep_doc.solutions[0].solve_time_sec:.2f}s | "
            f"completadas_congeladas={len(rep_doc.context.completed_appointments)} | "
            f"tareas_movidas={d_doc.moved_count} | pacientes_afectados={list(d_doc.affected_participants)}"
        )

    if args.export_dir:
        out_dir = Path(args.export_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        for sol in solutions:
            export_schedule_json(sol, out_dir / f"schedule_{sol.profile_name}.json", dataset=ds)
            export_schedule_csv(sol, out_dir / f"schedule_{sol.profile_name}.csv", dataset=ds)
        (out_dir / "capacity_report.json").write_text(
            json.dumps(capacity_report_to_dict(cap_report), indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        if scenario_results:
            (out_dir / "scenarios_summary.json").write_text(
                json.dumps(
                    {k: scenario_result_to_dict(v) for k, v in scenario_results.items()},
                    indent=2,
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
        print(f"\n  Archivos exportados correctamente a: {out_dir.resolve()}")


if __name__ == "__main__":
    main()
