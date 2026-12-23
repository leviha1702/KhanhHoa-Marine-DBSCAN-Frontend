import type { CDPSession } from '@playwright/test';

// Cách đo heap người dùng chốt 2026-12-21 (lựa chọn a, sau vòng 2): chỉ tính đối tượng ứng dụng và DOM.
// - appMB: tổng self_size các nút heap snapshot trừ loại 'code' (mã V8 biên dịch, JIT; tăng theo số màn hình đã mở, không phải rò rỉ).
// - domNodes, listeners: Memory.getDOMCounters sau 2 lần thu gom rác.
// Ngưỡng của cổng giữ nguyên 110%, áp cho cả ba số.

export type HeapSample = { appMB: number; domNodes: number; listeners: number };

export async function sampleHeap(cdp: CDPSession): Promise<HeapSample> {
  // Vòng 3: networkidle tới trước khi React vẽ xong (đo thử: 405 -> 634 nút sau 300 ms ở /app/quan-tri/vung),
  // và DOM đã tách khỏi trang chỉ được Blink giải phóng sau vài lần thu gom (đo 22/12: 2 lần thu gom còn giữ 1.200-2.200 nút
  // của màn hình trước, 3 lần cách 300 ms thì về đúng mức của màn hình mở mới). Nên: thu gom ít nhất 3 lần, mỗi lần cách 300 ms,
  // tới khi bộ đếm DOM không đổi giữa hai lần (tối đa 10 lần) rồi mới lấy mẫu. Ngưỡng không đổi.
  let nodes = -1;
  let jsEventListeners = -1;
  for (let i = 0; i < 10; i++) {
    await cdp.send('HeapProfiler.collectGarbage');
    await new Promise((ok) => setTimeout(ok, 300));
    const next = await cdp.send('Memory.getDOMCounters');
    const same = next.nodes === nodes && next.jsEventListeners === jsEventListeners;
    ({ nodes, jsEventListeners } = next);
    if (same && i >= 2) break;
  }
  const chunks: string[] = [];
  const onChunk = (e: { chunk: string }) => chunks.push(e.chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', onChunk);
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', onChunk);
  // Vòng 3 (22/12): tắt HeapProfiler sau khi chụp. Để bật, nó giữ lại DOM đã tách của các màn hình trước một cách ngẫu nhiên
  // (cùng một trang lúc 1.430, lúc 2.614, lúc 3.588 nút), làm điều kiện "nửa sau không cao hơn nửa đầu" lúc đạt lúc không.
  // Lần chụp sau tự bật lại. Ngưỡng 110% và các điều kiện so sánh không đổi.
  await cdp.send('HeapProfiler.disable');
  const snap = JSON.parse(chunks.join('')) as { snapshot: { meta: { node_fields: string[]; node_types: [string[]] } }; nodes: number[] };
  const fields = snap.snapshot.meta.node_fields;
  const width = fields.length;
  const typeAt = fields.indexOf('type');
  const sizeAt = fields.indexOf('self_size');
  const codeType = snap.snapshot.meta.node_types[0].indexOf('code');
  let bytes = 0;
  for (let i = 0; i < snap.nodes.length; i += width) {
    if (snap.nodes[i + typeAt] !== codeType) bytes += snap.nodes[i + sizeAt];
  }
  return { appMB: +(bytes / 1024 / 1024).toFixed(3), domNodes: nodes, listeners: jsEventListeners };
}

export const fmtSamples = (s: HeapSample[]) =>
  s.map((x) => `${x.appMB}MB/${x.domNodes}n/${x.listeners}l`).join(' -> ');
