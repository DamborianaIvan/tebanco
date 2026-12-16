import { useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { gameNet } from '../../../shared/ledger.js';
import { displayDate, fmt, usd } from '../lib/format.js';

const axisAmount = value => fmt.format(value / 100);
const tooltipStyle = { background: '#15241d', border: '1px solid #365245', borderRadius: 12 };

export default function PerformanceChart({ summary }) {
  const [mode, setMode] = useState('balance');
  const reducedMotion = useReducedMotion();
  const bySession = mode === 'sessions';
  const points = useMemo(() => {
    if (bySession) {
      return summary.ordered.filter(record => record.type === 'session').map((record, index) => ({
        index: index + 1, label: displayDate(record.date), amount: gameNet(record)
      }));
    }
    return summary.balances.map((amount, index) => ({
      index, amount, label: index ? displayDate(summary.ordered[index - 1].date) : 'Inicio'
    }));
  }, [bySession, summary]);
  const tickLabel = index => points[index - (bySession ? 1 : 0)]?.label;
  const Chart = bySession ? BarChart : AreaChart;

  return (
    <section className="surface chart-panel" aria-labelledby="chart-title">
      <div className="section-heading">
        <div><h2 id="chart-title">Evolución</h2><p className="muted">{bySession ? 'Resultado de juego por sesión, sin bonos' : 'Saldo de banca en USD'}</p></div>
        <div className="segment" aria-label="Vista del gráfico">
          <button aria-pressed={!bySession} onClick={() => setMode('balance')}>Banca</button>
          <button aria-pressed={bySession} onClick={() => setMode('sessions')}>Sesiones</button>
        </div>
      </div>
      {bySession && !points.length ? <div className="chart-slot empty">Todavía no hay sesiones registradas.</div> : (
        <div className="chart-slot">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={80}>
            <Chart data={points} accessibilityLayer margin={{ top: 12, right: 14, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="bankroll-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#82efae" stopOpacity={0.28}/>
                  <stop offset="100%" stopColor="#82efae" stopOpacity={0.02}/>
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#293b32" vertical={false} />
              <XAxis dataKey="index" tickFormatter={tickLabel} minTickGap={28} tick={{ fill: '#acbdb3', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={axisAmount} width={65} tick={{ fill: '#acbdb3', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip formatter={value => usd(value)} labelFormatter={tickLabel} contentStyle={tooltipStyle} itemStyle={{ color: '#eaf5ec' }} labelStyle={{ color: '#eaf5ec' }}/>
              {bySession ? <>
                <ReferenceLine y={0} stroke="#71847b" />
                <Bar dataKey="amount" name="Resultado" fill="#82efae" radius={3} maxBarSize={30} isAnimationActive={!reducedMotion} animationDuration={300}/>
              </> : (
                <Area type="linear" dataKey="amount" name="Banca" stroke="#82efae" strokeWidth={2.5} fill="url(#bankroll-fill)" dot={points.length === 1} isAnimationActive={!reducedMotion} animationDuration={350}/>
              )}
            </Chart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
