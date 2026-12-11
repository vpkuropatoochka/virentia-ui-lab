"""Render descriptive plots from the same raw measurements as the JS analysis."""
import json
import statistics
import sys
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

out = Path(sys.argv[1])
raw = json.loads((out / "raw.json").read_text())
labels = list(raw["config"]["sizes"])
fig, axes = plt.subplots(3, 1, figsize=(7.1, 8.4), constrained_layout=True)
colors = ["#245575", "#777777", "#a24825"]
markers = ["o", "s", "^"]
for i, (label, color, marker) in enumerate(zip(labels, colors, markers)):
    rows = [(j, r) for j, r in enumerate(raw["runs"], 1) if r["label"] == label]
    med = [statistics.median(r["ms"]) for _, r in rows]
    axes[0].boxplot(med, positions=[i+1], widths=.45, showfliers=False)
    axes[0].scatter([i+1+.12*(j/(len(med)-1)-.5) for j in range(len(med))], med, color=color, s=14)
    all_ms = sorted(v for _, r in rows for v in r["ms"])
    axes[1].step(all_ms, [(j+1)/len(all_ms) for j in range(len(all_ms))], where="post", label=label, color=color)
    axes[2].plot([j for j,_ in rows], med, marker=marker, label=label, color=color, lw=1, ms=4)
axes[0].set(xticks=range(1,len(labels)+1),xticklabels=labels,ylabel="Медиана процесса, мс",title="Распределение медиан по конфигурациям")
axes[1].set(xlabel="Задержка операции, мс",ylabel="Доля операций ≤ x",title="Эмпирическая функция распределения (ECDF)")
axes[2].set(xlabel="Порядковый номер процесса",ylabel="Медиана процесса, мс",title="Стабильность измерений во времени")
for ax in axes: ax.grid(axis="y", alpha=.2)
for ax in axes[1:]: ax.legend()
fig.savefig(out/"plots.png", dpi=150)
