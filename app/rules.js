// @ts-check
/** @typedef {{id: string, role: "Owner"|"Supervisor"|"Technician"}} Actor */
/** @typedef {{technician:string, date:string, time:string, id?:string}} Slot */
/** @typedef {{value:number, paid:number}} Balance */

/** @param {Balance} job */
export function due(job) {
  return Math.round((job.value - job.paid) * 100) / 100;
}

/**
 * @param {{by:string, submittedBy?:string}} report
 * @param {Actor} me
 * @param {boolean} sample
 */
export function canReview(report, me, sample = false) {
  if (me.role === "Technician") return false;
  if (sample && me.role === "Owner") return true;
  return (
    (report.submittedBy || report.by) !== me.id &&
    (!report.submittedBy ||
      report.submittedBy === report.by ||
      report.submittedBy === "owner" ||
      me.role === "Owner")
  );
}

/**
 * @template {Slot & {id:string,status:string}} Job
 * @param {Job[]} jobs
 * @param {Slot} candidate
 */
export function conflicts(jobs, candidate) {
  if (!candidate.technician) return [];
  return jobs.filter(
    (j) =>
      j.id !== candidate.id &&
      j.status !== "Completed" &&
      j.technician === candidate.technician &&
      j.date === candidate.date &&
      j.time === candidate.time,
  );
}
