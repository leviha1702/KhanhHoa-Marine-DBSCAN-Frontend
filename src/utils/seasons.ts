// N1 - lọc nhanh nhóm tháng mùa gió. Ranh giới tháng chờ giảng viên xác nhận (roadmap N1).
export type Season = 'all' | 'ne' | 'sw';
export const SEASONS: { id: Season; label: string; months: number[] }[] = [
  { id: 'all', label: 'Cả năm', months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { id: 'ne', label: 'Gió mùa Đông Bắc (11-4)', months: [11, 12, 1, 2, 3, 4] },
  { id: 'sw', label: 'Gió mùa Tây Nam (5-10)', months: [5, 6, 7, 8, 9, 10] },
];
export const inSeason = (month: string, s: Season) => SEASONS.find((x) => x.id === s)!.months.includes(Number(month.slice(5, 7)));
