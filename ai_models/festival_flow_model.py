"""
HeritagePulse - Festival What-If Flow & Dispersal Simulator (AI&DS Team)
Models a heritage complex as a capacity graph to detect bottlenecks
during gate closures, festival processions, and sudden rain-shelter rushes.
"""

from __future__ import annotations

import networkx as nx


def build_heritage_graph() -> nx.DiGraph:
    """Construct directed pedestrian capacity graph of micro-zones and exits."""
    g = nx.DiGraph()
    zones = {
        "main-gopuram": {"capacity": 90, "sheltered": False, "exit_width": 6},
        "nandi-courtyard": {"capacity": 140, "sheltered": False, "exit_width": 0},
        "inner-sanctum": {"capacity": 45, "sheltered": True, "exit_width": 0},
        "fresco-hall": {"capacity": 50, "sheltered": True, "exit_width": 2},
        "stepwell-pavilion": {"capacity": 65, "sheltered": True, "exit_width": 4},
    }
    for zid, attrs in zones.items():
        g.add_node(zid, **attrs)

    edges = [
        ("main-gopuram", "nandi-courtyard", 40),
        ("nandi-courtyard", "inner-sanctum", 18),
        ("nandi-courtyard", "fresco-hall", 22),
        ("nandi-courtyard", "stepwell-pavilion", 30),
        ("fresco-hall", "stepwell-pavilion", 20),
    ]
    for u, v, cap in edges:
        g.add_edge(u, v, flow_cap=cap)
        g.add_edge(v, u, flow_cap=cap)
    return g


def simulate_surge(
    initial_counts: dict[str, int],
    rain_rush: bool = False,
    close_main_gate: bool = False,
    crowd_multiplier: float = 1.0,
    steps: int = 6,
) -> list[dict]:
    """Simulate 10-minute intervals of pedestrian redistribution and bottleneck risk."""
    g = build_heritage_graph()
    counts = {k: int(v * crowd_multiplier) for k, v in initial_counts.items()}
    timeline = []

    for step in range(1, steps + 1):
        next_counts = dict(counts)
        if rain_rush:
            outdoor = ["main-gopuram", "nandi-courtyard"]
            shelters = ["inner-sanctum", "fresco-hall", "stepwell-pavilion"]
            for src in outdoor:
                moving = int(counts.get(src, 0) * 0.25)
                next_counts[src] = max(0, next_counts[src] - moving)
                per_shelter = moving // len(shelters)
                for dst in shelters:
                    next_counts[dst] = next_counts.get(dst, 0) + per_shelter

        if close_main_gate:
            diverted = int(next_counts.get("main-gopuram", 0) * 0.35)
            next_counts["main-gopuram"] = max(0, next_counts["main-gopuram"] - diverted)
            next_counts["stepwell-pavilion"] += diverted

        bottlenecks = [
            zid
            for zid, attrs in g.nodes(data=True)
            if next_counts.get(zid, 0) / attrs["capacity"] >= 0.85
        ]
        timeline.append({"minute": step * 10, "counts": next_counts, "bottlenecks": bottlenecks})
        counts = next_counts
    return timeline


if __name__ == "__main__":
    sample = {
        "main-gopuram": 42,
        "nandi-courtyard": 85,
        "inner-sanctum": 24,
        "fresco-hall": 19,
        "stepwell-pavilion": 22,
    }
    for row in simulate_surge(sample, rain_rush=True, crowd_multiplier=1.4):
        print(f"T+{row['minute']}m | bottlenecks={row['bottlenecks']} | counts={row['counts']}")
