export interface IClassSchedule {
  offeredCourseId: string;
  classroomId: string;
  day: string;
  startTime: string;
  endTime: string;
  isActive?: boolean;
}
