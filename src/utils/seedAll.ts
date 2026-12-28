import { seedAcademicBuildings } from "./seedClass";
import { seedCourses } from "./seedCourse";
import { seedDatabase } from "./seedData";
import { seedHandbook } from "./seedHandbook";
import { seedTerm } from "./seedTerm";

/** Every seed skips what already exists, so running it again is safe */
export const seedAll = async () => {
  await seedDatabase();
  await seedCourses();
  await seedAcademicBuildings();
  await seedHandbook();
  await seedTerm();
};
