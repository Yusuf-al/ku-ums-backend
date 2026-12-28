import type { IDisciplineOverview } from "../modules/disciplines/discipline.interface";

export interface IHandbookSchool {
  name: string;
  code: string; // ours: the handbook gives schools no code
  location: string;
  disciplines: {
    code: string;
    name: string;
    description: string;
    overview: IDisciplineOverview;
  }[];
}

/**
 * Student Handbook 2026: sections 1.3 and 2.9 (pages 16 and 32 to 105).
 * Deans and heads are left out on purpose, the super admin appoints them.
 */
export const HANDBOOK_SCHOOLS: IHandbookSchool[] = [
  {
    name: "Science, Engineering & Technology School",
    code: "SET",
    location: "1st floor, Academic Building 01",
    disciplines: [
      {
        code: "01",
        name: "Architecture Discipline",
        description:
          "With a profound commitment to Bengal's unique culture, architectural heritage and deltaic landscape, Architecture Discipline of Khulna University (ArchKU) is committed to producing a new generation of architects prepared to meet the emerging local, regional and global challenges. It is one of the first four disciplines of Khulna University, which began its journey in 1991.",
        overview: {
          iscedCode: "0731",
          vision:
            "Architecture Discipline, Khulna University (ArchKU) aspires to become a centre of academic excellence in producing graduates who would advocate moral values, context, inquiry and research, problem-solving, synthesis, leadership, and lifelong learning in creating a healthy built environment while addressing the emerging needs and challenges of societies.",
          mission: [
            "Contribute to critical discourses, inquiry, and innovation while addressing the emerging needs, challenges, and aspirations of the contingent and changing world.",
            "Provide education that celebrates contextual knowledge and promotes responsibility and responsiveness in designing healthy, safe, and sustainable buildings and cities.",
            "Inspire lifelong learning with the necessary ethics, attitudes, skills, and commitment to change.",
          ],
          objectives: [
            "To enable a thought-provoking learning environment founded on critical inquiry, innovation, and experimentation, while prioritizing the unique cultural landscape of Bangladesh.",
            "To educate students with contextual knowledge, responsiveness, professional skills, and attitudes in designing buildings and cities that would ensure health, safety, and sustainability ascertained by a rigorous interdisciplinary exchange between emerging discourses, practices, and socio-environmental needs, aspirations, and challenges.",
            "To produce skilled and committed professionals with a solid contextual foundation, who could act as leaders and team players, pioneer diversified career paths, and yield novel design approaches, thinking, and methodologies to tackle the challenges posed by the contingent and changing world.",
          ],
          highlights: [
            "Established with vision and legacy",
            "Experienced Faculty Members",
            "Studio-based Learning",
            "Sustainability Driven Design",
            "Global Perspective, Local Commitment",
          ],
          programs: [
            {
              name: "Bachelor of Architecture",
              years: "5",
              offeredCredits: "206",
              requiredCredits: "176",
            },
            {
              name: "Master of Architecture (mixed mode, dissertation)",
              years: "1.5",
              offeredCredits: "54",
              requiredCredits: "48",
            },
            {
              name: "Master of Science in Human Settlements",
              years: "1.5",
              offeredCredits: "48",
              requiredCredits: "42",
            },
            {
              name: "PhD in Architecture",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 7,
            },
            {
              label: "Lab",
              count: 6,
            },
            {
              label: "Support Staff",
              count: 7,
            },
          ],
          labs: [],
          faculty: {
            professor: 6,
            associateProfessor: 6,
            assistantProfessor: 8,
            lecturer: 5,
          },
          studentTeacherRatio: "11:1",
        },
      },
      {
        code: "02",
        name: "Computer Science and Engineering Discipline",
        description:
          "The Computer Science and Engineering (CSE) Discipline of Khulna University is one of Bangladesh's oldest and most renowned engineering Disciplines. In 1991, it started teaching Computer Science and Engineering in Bangladesh just after BUET.",
        overview: {
          iscedCode: "0714",
          vision:
            "To be a globally recognized center of excellence by fostering strong foundational knowledge and advanced technical capabilities through quality education, research, and innovation, contributing to sustainable societal transformation.",
          mission: [
            "To advance knowledge, innovation, and excellence in computing and technology.",
            "To empower students to become creative, skilled, and ethical professionals.",
            "To inspire students to contribute meaningfully to technological development, both locally and globally.",
            "To foster an environment that encourages lifelong learning, research, and innovation.",
          ],
          objectives: [
            "Strengthen students' core knowledge and practical skills in computing, software development, and hardware through structured courses, labs, and workshops.",
            "Facilitate participation in competitive programming contests, coding challenges, and hackathons to enhance problem-solving and analytical abilities.",
            "Promote engagement in research, innovation, and project-based learning to apply theoretical knowledge to real-world technological problems.",
            "Foster ethical, professional, and socially responsible behavior in students' academic, technical, and professional endeavors.",
          ],
          highlights: [
            "Data-Driven Decision",
            "Hands-on Lab Facilities",
            "Industry and Research Oriented",
            "Outcome-Based Engineering Curriculum",
          ],
          programs: [
            {
              name: "BSc (Hons) in CSE",
              years: "4",
              offeredCredits: "238.5",
              requiredCredits: "157.5",
            },
            {
              name: "MSc Engg. (CSE) / M.Engg. (CSE)",
              years: "1.5",
              offeredCredits: "154",
              requiredCredits: "40",
            },
            {
              name: "Master's, mixed mode (dissertation)",
              years: "1.5",
              offeredCredits: "145",
              requiredCredits: "41",
            },
            {
              name: "Master's, mixed mode (project)",
              years: "1.5",
              offeredCredits: "145",
              requiredCredits: "41",
            },
            {
              name: "PhD in CSE",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 5,
            },
            {
              label: "Lab",
              count: 5,
            },
            {
              label: "Support Staff",
              count: 13,
            },
          ],
          labs: [
            "Software Development Lab",
            "Programming Lab",
            "Hardware Lab",
            "AI Lab",
            "Digital System Design Lab",
          ],
          faculty: {
            professor: 10,
            associateProfessor: 3,
            assistantProfessor: 9,
            lecturer: 2,
          },
          studentTeacherRatio: "10:1",
        },
      },
      {
        code: "04",
        name: "Urban and Rural Planning Discipline",
        description:
          "Urban and Rural Planning (URP) Discipline was opened at Khulna University in 1991 as the pioneer school of undergraduate-level planning education in Bangladesh. The aim of the Discipline was to promote planning in Bangladesh and to produce world-class urban planners.",
        overview: {
          iscedCode: "0731",
          vision:
            "Urban and Rural Planning Discipline aspires to be a center of excellence in training, research and professional guidance in the field of urban and rural studies both locally and globally.",
          mission: [
            "To produce graduates with high-level professional skills for the nation and the region in the field of urban and rural planning and development through training, research and professional guidance.",
            "To engage in academic and applied research that advances planning thought and practice for enhancing the quality of place.",
            "To integrate disciplinary knowledge with application so that students can gain both knowledge and skills for building their careers.",
            "To transform information into knowledge, knowledge into judgment, and judgment into action that addresses complex problems related to planning issues.",
          ],
          objectives: [],
          highlights: [
            "First Undergraduate Program in Bangladesh",
            "Advanced Spatial Laboratories",
            "Contextual and Applied Research",
            "Leadership in Spatial Design",
          ],
          programs: [
            {
              name: "Bachelor of Urban and Rural Planning",
              years: "4",
              offeredCredits: "173",
              requiredCredits: "155",
            },
            {
              name: "Master of Urban and Rural Planning (coursework)",
              years: "1",
              offeredCredits: "69",
              requiredCredits: "48",
            },
            {
              name: "Master of Urban and Rural Planning (dissertation)",
              years: "1.5",
              offeredCredits: "84",
              requiredCredits: "54",
            },
            {
              name: "Master of Urban and Rural Planning (project)",
              years: "1.5",
              offeredCredits: "75",
              requiredCredits: "54",
            },
            {
              name: "Master of Urban and Rural Planning (internship)",
              years: "1.5",
              offeredCredits: "75",
              requiredCredits: "54",
            },
            {
              name: "Master of Urban and Rural Planning (research)",
              years: "2",
              offeredCredits: "54",
              requiredCredits: "54",
            },
            {
              name: "PhD in Urban and Rural Planning",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 5,
            },
            {
              label: "Lab",
              count: 4,
            },
            {
              label: "Support Staff",
              count: 8,
            },
          ],
          labs: [
            "Photogrammetry",
            "Engineering Survey",
            "GIS",
            "Remote Sensing",
            "Smart City Innovation",
          ],
          faculty: {
            professor: 11,
            associateProfessor: 3,
            assistantProfessor: 6,
            lecturer: 3,
          },
          studentTeacherRatio: "9:1",
        },
      },
      {
        code: "09",
        name: "Electronics and Communication Engineering Discipline",
        description:
          "Khulna University introduced the first-ever Electronics and Communication Engineering degree in Bangladesh in 1997, aiming to provide high-quality tertiary education in modern engineering and telecommunication technology. Since its inception, the program has played a significant role in the development of communication engineering the Graduates of the program serve in a variety of industries, including electrical, electronics, telecommunication, and IT, both nationally and globally.",
        overview: {
          iscedCode: "0714",
          vision:
            "The Discipline strives to build a knowledge-based society employing technological capabilities.",
          mission: [
            "To produce a technologically enriched community.",
            "To establish a unique learning environment and offer the highest quality of education to enable the students to face the current and future challenges in the electronics and communication engineering field.",
            "To promote the culture of innovation and research in contemporary subjects, collaborating with reputed national and international institutions.",
          ],
          objectives: [
            "To conduct theoretical and practical studies and research in the field of electronics and communication engineering through various programs such as Bachelor, Masters and PhD.",
            "To take a leadership role in the field of electronics and communication engineering at home and abroad.",
            "To minimize the digital divide of the society.",
          ],
          highlights: [
            "Telecommunications and IT Focus",
            "Cutting-Edge Lab Facilities",
            "Addressing the Digital Divide",
            "Global Professional Integration",
          ],
          programs: [
            {
              name: "BSc (Hons) in ECE",
              years: "4",
              offeredCredits: "212",
              requiredCredits: "160",
            },
            {
              name: "Master of ECE (dissertation)",
              years: "1.5",
              offeredCredits: "229",
              requiredCredits: "40",
            },
            {
              name: "Master of ECE (project)",
              years: "1.5",
              offeredCredits: "217",
              requiredCredits: "40",
            },
            {
              name: "Master of ECE (research)",
              years: "2",
              offeredCredits: "45",
              requiredCredits: "45",
            },
            {
              name: "PhD in ECE",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 4,
            },
            {
              label: "Lab",
              count: 5,
            },
            {
              label: "Support Staff",
              count: 8,
            },
          ],
          labs: [],
          faculty: {
            professor: 15,
            associateProfessor: 2,
            assistantProfessor: 4,
          },
          studentTeacherRatio: "11:1",
        },
      },
      {
        code: "12",
        name: "Mathematics Discipline",
        description:
          "Mathematics Discipline at Khulna University started offering a four-year undergraduate program in Mathematics from the session 1998-1999, abbreviated as B.Sc. (Hons.) in Mathematics. The A. F. Mujibur Rahman Foundation has started awarding Gold Medal rewards to students who excel in mathematics each year since 2010.",
        overview: {
          iscedCode: "0541",
          vision:
            "Our vision is to be recognized internationally for excellence in research and teaching and nationally for high-quality service, to be a world-class Discipline and to contribute to today's society.",
          mission: [
            "Committed to providing effective and innovative graduates and undergraduate education in mathematics in order to prepare them to succeed in their further studies and careers by educating and providing sufficient facilities to produce high-level human power and enhance capacity building through retraining, in order to meet the needs and challenges of the nation and to establish and foster national and international integration and development.",
          ],
          objectives: [
            "Encourage students to participate in the learning experience through participation in the classroom, involvement in faculty- directed student research, student oriented seminars, and other related activities.",
            "Advance the scientific method and mathematical reasoning as tools for problem solving and engagement with the research process.",
            "Work with students to understand core mathematical and scientific concepts, supporting student learning at all skill levels in foundational science and mathematics.",
            "Prepare students and employees to bring mathematical and scientific reasoning skills to their academic and professional careers.",
            "Raise awareness for partners with faculty, student support organizations, and others of the importance of mathematics in developing critical thinking skills across the curriculum.",
          ],
          highlights: [
            "Research and Teaching Excellence",
            "Distinguished Merit Recognition",
            "Scientific and Analytical Reasoning",
            "Interactive and Research-Driven Learning",
            "Multi-disciplinary Career Preparation",
          ],
          programs: [
            {
              name: "BSc (Hons) in Mathematics",
              years: "4",
              offeredCredits: "194",
              requiredCredits: "148",
            },
            {
              name: "MSc in Applied Mathematics (coursework)",
              years: "1",
              offeredCredits: "155",
              requiredCredits: "40",
            },
            {
              name: "MSc in Applied Mathematics (dissertation, project or internship)",
              years: "1.5",
              offeredCredits: "155",
              requiredCredits: "40",
            },
            {
              name: "MSc in Applied Mathematics (research)",
              years: "2",
              offeredCredits: "45",
              requiredCredits: "45",
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 4,
            },
            {
              label: "Lab",
              count: 1,
            },
            {
              label: "Support Staff",
              count: 7,
            },
          ],
          labs: [],
          faculty: {
            professor: 11,
            associateProfessor: 3,
            assistantProfessor: 3,
            lecturer: 3,
          },
          studentTeacherRatio: "13:1",
        },
      },
      {
        code: "17",
        name: "Physics Discipline",
        description:
          "Physics discipline was founded at Khulna University in July 2009. Its academic activities were started in July 2010 enrolling 47 undergraduate students. At present, the discipline offers B.Sc. (Hon's), M.S. degrees in Physics, and Ph.D. The qualified, dynamic, and dedicated faculty members are committed to promote the reputation of the university by their academic excellence and conducting outstanding research with the students in different branches of physics. Laboratories of the discipline for undergraduate and graduate students are well equipped with sophisticated devices. Its curricula are reviewed constantly to prepare its graduates to face the challenge of the coming century and to fulfill the Khulna University's role as a leading university of Bangladesh.",
        overview: {
          iscedCode: "0533",
          vision:
            "To provide state-of-the-art knowledge of Physics to foster competence and skills for the future.",
          mission: [
            "The Discipline is dedicated to creating and spreading creative scientific insights regarding Physics fundamentals and their utilization across various interdisciplinary domains.",
            "Both faculty and students collaborate to push the boundaries of scientific understanding, particularly in Physics.",
            "This procedure intertwines the initial methodological teachings in classrooms and labs, ongoing research within and beyond the Discipline's labs, and sharing findings through professional avenues and educational settings.",
            "Beyond advancing scientific knowledge, the ultimate goal is to equip future generations with a deep understanding of both the fundamentals and contemporary applications of key physical principles, positioning them at the forefront of scientific and technological progress.",
          ],
          objectives: [
            "To emphasize the role of physics in life science and other fields.",
            "To encompass theoretical, experimental and computational aspects of physics education.",
            "To provide the students with a broad spectrum of physics courses and enhance their intellectual and analytical skills.",
            "To develop the capability of the faculty members in teaching, research and community services.",
            "To seek university or industry funding for research projects both at home and abroad.",
            "To build the collaboration with other universities and research organizations.",
          ],
          highlights: [
            "Established Research Excellence",
            "Well-Equipped Laboratories",
            "Comprehensive Curricular Spectrum",
            "National and Global Collaborations",
          ],
          programs: [
            {
              name: "BSc (Hons) in Physics",
              years: "4",
              offeredCredits: "179",
              requiredCredits: "152",
            },
            {
              name: "MSc in Physics (coursework)",
              years: "1",
              offeredCredits: "96",
              requiredCredits: "40",
            },
            {
              name: "MSc in Physics (dissertation)",
              years: "1.5",
              offeredCredits: "111",
              requiredCredits: "43",
            },
            {
              name: "MSc in Physics (project)",
              years: "1.5",
              offeredCredits: "105",
              requiredCredits: "41",
            },
            {
              name: "PhD in Physics",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 3,
            },
            {
              label: "Lab",
              count: 4,
            },
            {
              label: "Support Staff",
              count: 6,
            },
          ],
          labs: [],
          faculty: {
            professor: 6,
            associateProfessor: 7,
            assistantProfessor: 4,
            lecturer: 2,
          },
          studentTeacherRatio: "13:1",
        },
      },
      {
        code: "18",
        name: "Chemistry Discipline",
        description:
          "Chemistry is a relatively new Discipline in the Science, Engineering & Technology School at Khulna University. In order to offer a Bachelor's in Chemistry (Honor's) Degree, Chemistry Discipline launched its academic activities on 1st July 2009, with forty-five students and three faculty members. Currently, the teaching team includes highly experienced faculty members.",
        overview: {
          iscedCode: "0531",
          vision:
            "Chemistry Discipline endeavours to be a nationally recognized model for educating and graduating students prepared to compete in and contribute to the ever-changing, technology-centred world. It aims to achieve excellence and leadership in chemistry-based teaching, fundamental research and innovative applications to ensure industrial and socio-economic developments in Bangladesh.",
          mission: [
            "To offer both basic and advanced chemistry courses, lab experiences, and research activities.",
            "To develop students' ability and skill to acquire expertise over solving both theoretical and applied chemistry problems.",
            "To enable students to undertake further studies in multidisciplinary areas.",
            "To provide an environment that ensures development of students in a holistic manner.",
            "To enable the graduates to overcome the national as well as international competitive environment.",
            "To enable the graduates for self-employment/entrepreneurship.",
          ],
          objectives: [
            "To offer both basic and advanced chemistry courses, lab experiences, and research activities.",
            "To develop students' ability and skill to acquire expertise over solving both theoretical and applied chemistry problems.",
            "To enable students to undertake further studies in multidisciplinary areas.",
            "To provide an environment that ensures development of students in a holistic manner.",
            "To enable the graduates to overcome the national as well as international competitive environment.",
            "To enable the graduates for self-employment/entrepreneurship.",
          ],
          highlights: [
            "Technology-Centered Education",
            "Industrial and Socio-Economic Focus",
            "Advanced Lab and Research Experiences",
            "Multidisciplinary Study Opportunities",
            "Entrepreneurial Career Guidance",
          ],
          programs: [
            {
              name: "BSc (Hons) in Chemistry",
              years: "4",
              offeredCredits: "176",
              requiredCredits: "152",
            },
            {
              name: "MSc in Chemistry (coursework)",
              years: "1",
              offeredCredits: "76",
              requiredCredits: "40",
            },
            {
              name: "MSc in Physical Chemistry",
              years: "1.5",
              offeredCredits: "70",
              requiredCredits: "50",
            },
            {
              name: "MSc in Organic Chemistry",
              years: "1.5",
              offeredCredits: "70",
              requiredCredits: "50",
            },
            {
              name: "MSc in Inorganic Chemistry",
              years: "1.5",
              offeredCredits: "70",
              requiredCredits: "50",
            },
            {
              name: "PhD in Chemistry",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 3,
            },
            {
              label: "Lab",
              count: 3,
            },
            {
              label: "Support Staff",
              count: 13,
            },
          ],
          labs: [],
          faculty: {
            professor: 8,
            associateProfessor: 7,
            assistantProfessor: 5,
            lecturer: 1,
          },
          studentTeacherRatio: "11:1",
        },
      },
      {
        code: "20",
        name: "Statistics Discipline",
        description:
          "Statistics Discipline initiated academic activities in the session 2011-12 to meet the need to produce quality statistician professionals. The Bachelor of Science (Honor's) program given by the Discipline is one of Bangladesh's most distinguished undergraduate statistics degrees. This Discipline provides with excellent education and research in physical science and public health. The OBE curriculum is specifically designed to generate proficient statistics professionals who can think critically and lead. Graduates of this subject have already made a name for themselves in both professional and non-professional work markets. Our graduates are prepared to face the countries and the world's future resource concerns and environmental issues. Master's, MPhil and PhD programs are also running in this Discipline for the graduates' academic excellence.",
        overview: {
          iscedCode: "0542",
          vision:
            "To develop the next generation of statistics professionals by achieving excellence in teaching and research to meet the increasing demand for Statistics.",
          mission: [
            "To produce competent graduates who will oversee premium research, instruction, and innovation in the field of statistics and other multidisciplinary areas to satisfy the demands of a fast-changing world.",
            "To provide excellent training in data acquisition, processing, and analysis, blending theory with a practice involving interactive learning processes.",
            "To organize workshops, seminars, conferences, and research collaborations for enhancing research and teaching.",
            "To disseminate the knowledge of Statistics to understand scientific and social phenomena better.",
          ],
          objectives: [
            "To conduct education and research in the field of Statistical modeling, Biostatistics, Epidemiology, Public Health, Bioinformatics, Econometrics, Experimental designs, Time Series Analysis, Artificial Intelligence, Engineering, Social aspects etc. through various programs, such as Bachelor's, Masters' and Ph.D.",
            "To contribute the sustainable development and industrial revolution in different sectors utilizing statistical tool and techniques.",
            "To communicate effectively with skills in research collaboration and teamwork.",
            "To provide full support across the university for research and professional development of faculty as well as of students.",
          ],
          highlights: [
            "Diverse Research Applications",
            "Professional Competency and Data Training",
            "Research and Seminar Collaborations",
            "Strong Market Footprint",
          ],
          programs: [
            {
              name: "BSc (Hons) in Statistics",
              years: "4",
              offeredCredits: "174",
              requiredCredits: "160",
            },
            {
              name: "Master of Statistics (coursework)",
              years: "1",
              offeredCredits: "79",
              requiredCredits: "40",
            },
            {
              name: "Master of Statistics (dissertation)",
              years: "1.5",
              offeredCredits: "85",
              requiredCredits: "40",
            },
            {
              name: "Master of Statistics (project)",
              years: "1.5",
              offeredCredits: "82",
              requiredCredits: "40",
            },
            {
              name: "Master of Statistics (research)",
              years: "2",
              offeredCredits: "50",
              requiredCredits: "40",
            },
            {
              name: "MPhil",
              years: "2",
              offeredCredits: null,
              requiredCredits: null,
            },
            {
              name: "PhD in Statistics",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 4,
            },
            {
              label: "Lab",
              count: 2,
            },
            {
              label: "Support Staff",
              count: 7,
            },
          ],
          labs: [],
          faculty: {
            professor: 1,
            associateProfessor: 5,
            assistantProfessor: 8,
            lecturer: 1,
          },
          studentTeacherRatio: "14:1",
        },
      },
    ],
  },
  {
    name: "Management and Business Administration School",
    code: "MBAS",
    location: "Ground floor, Academic Building 03",
    disciplines: [
      {
        code: "03",
        name: "Business Administration Discipline",
        description:
          "Khulna University's Business Administration Discipline is the first in Bangladesh to introduce a four-year Bachelor of Business Administration (BBA) degree from 1991. To date, 26 batches of students have obtained the BBA degree from this Discipline. This Discipline has been conducting specialized training programs for naval officers in Bangladesh since 1995, including naval officers from Sri Lanka, India, Maldives and Nigeria.",
        overview: {
          iscedCode: "0413",
          vision:
            "Becoming a global partner in business education through achieving excellence in teaching, research, innovation and community service to ensure sustainable growth in the country's entrepreneurship, businesses and economy.",
          mission: [
            "To provide management education in order to prepare business leaders who will be capable of facing the present economic challenges resulting from the globalization of business and playing an instrumental role in accelerating the economic growth of Bangladesh.",
          ],
          objectives: [
            "Develop dynamic corporate leaders and entrepreneurs.",
            "Achieve excellence in business education consistent with the demand of the twenty first century.",
            "Develop and promote ethics, morality, socially and environmentally responsible behavior through transformative research, education and collaborations.",
          ],
          highlights: [
            "BBA Pioneer in Bangladesh",
            "Global Partnership in Business",
            "Specialized Defense Training",
            "Leadership and Entrepreneurship Focus",
            "Social and Ethical Responsibility",
          ],
          programs: [
            {
              name: "Bachelor of Business Administration",
              years: "4",
              offeredCredits: "267",
              requiredCredits: "140",
            },
            {
              name: "MBA (dissertation)",
              years: "1.5-2",
              offeredCredits: "171",
              requiredCredits: "63",
            },
            {
              name: "MBA (coursework)",
              years: "1.5-2",
              offeredCredits: "171",
              requiredCredits: "60",
            },
            {
              name: "MBA (project or internship)",
              years: "1.5-2",
              offeredCredits: "171",
              requiredCredits: "60",
            },
            {
              name: "Evening MBA",
              years: "2",
              offeredCredits: "171",
              requiredCredits: "60",
            },
            {
              name: "Executive MBA",
              years: "2",
              offeredCredits: "143",
              requiredCredits: "50",
            },
            {
              name: "PhD in Business Administration",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 6,
            },
            {
              label: "Support Staff",
              count: 7,
            },
          ],
          labs: [],
          faculty: {
            professor: 15,
            associateProfessor: 6,
            assistantProfessor: 2,
            lecturer: 1,
          },
          studentTeacherRatio: "13:1",
        },
      },
      {
        code: "25",
        name: "Human Resource Management Discipline",
        description:
          "Bangladesh, being a country of emerging economic possibilities, requires manpower to turn into human resources. The learners of HRM Discipline are expected to be capable of playing leadership roles in the field of human resource management. HRM Discipline is the latest addition to the Management and Business Administration School (MBAS) at Khulna University. It started its journey in 2016 with 40 students.",
        overview: {
          iscedCode: "0413",
          vision:
            "To become one of the most prestigious centers of HRM education and research with the highest level of International acceptance.",
          mission: [
            "To provide quality and outcome-based education to the learners of different academic and research programs, such as BBA, MBA, MPhil, PhD.",
            "To conduct extensive basic and applied research in the field of 'Human Resource Management' in order to create new knowledge and solve business problems.",
            "To enrich the relationship between academicians and professionals to ensure sustainable learning.",
            "To make a meaningful contribution to the community through human capital development and.",
            "To ensure national and international collaboration of education and research programs.",
          ],
          objectives: [
            "To apply understanding of the processes of new venture creation and the critical knowledge necessary to manage the organization and employees.",
            "To develop systematic approach of Human Resource Management functions like HR planning, recruitment, selection, training and development, compensation, performance management and even termination of human resource.",
            "To establish HR as a business partner of the organization capable of facilitating all other business functions like marketing, finance, accounting, supply chain, production, and so on.",
            "To organize practical learning exposure; how norms, values, race, ethnicity etc. of employees and organization impact organizational productivity and relationship.",
            "To ensure sustainable human resource management practices for creating sustainable organization.",
          ],
          highlights: [
            "Strategic Capital Development",
            "Global Acceptance in HRM",
            "Systematic HR Functions",
            "Strategic Business Partnership",
            "Practical and Cultural Exposure",
          ],
          programs: [
            {
              name: "BBA in HRM",
              years: "4",
              offeredCredits: "167",
              requiredCredits: "140",
            },
            {
              name: "MBA in HRM (coursework)",
              years: "1.5",
              offeredCredits: "52",
              requiredCredits: "52",
            },
            {
              name: "MBA in HRM (dissertation)",
              years: "2",
              offeredCredits: "67",
              requiredCredits: "67",
            },
            {
              name: "MBA in HRM (project)",
              years: "2",
              offeredCredits: "56",
              requiredCredits: "56",
            },
            {
              name: "MBA in HRM (internship)",
              years: "2",
              offeredCredits: "55",
              requiredCredits: "55",
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 1,
            },
            {
              label: "Support Staff",
              count: 4,
            },
          ],
          labs: [],
          faculty: {
            associateProfessor: 4,
            assistantProfessor: 5,
            lecturer: 3,
          },
          studentTeacherRatio: "23:1",
        },
      },
    ],
  },
  {
    name: "Life Science School",
    code: "LSS",
    location: "1st floor, Academic Building 02",
    disciplines: [
      {
        code: "05",
        name: "Forestry and Wood Technology Discipline",
        description:
          "Forestry and Wood Technology (FWT) Discipline of Life Science School is one of the pioneer Disciplines of this University and the second program of its kind in Bangladesh, offering a 4-year Bachelor of Science (Hons.) in Forestry and a 1.5-year Master of Science in Forestry. These programs are designed to produce competent professionals who can think critically and lead in forest science and forest products applications within the country and abroad.",
        overview: {
          iscedCode: "0821",
          vision:
            "Imparting Education and conducting research for saving and expanding our scarce forest resources, ensuring their sustainable development and conservation.",
          mission: [
            "Teaching and researching various fields of forestry and wood science for care, creation, conservation and utilization of forest resources to promote sustainable forest sector development in Bangladesh.",
          ],
          objectives: [
            "To produce professionals with state-of-the-art knowledge and skill fit for fulfilling national and global demand for forest sector of 21st century.",
            "To enhance the intellectual ability, creative & practical skills to the learner require for sustainable management, conservation, utilization and governance of forest and forest resources.",
            "To conduct advance research in the field of forestry and wood science for knowledge generation.",
            "To carry out need based research, consultancy services and technology development with outreach activities and technology transfer.",
            "To contribute in countries natural resource management and development in respect of SDGs and 4th industrial revolution through research and information generation.",
            "To create awareness among the public and policy makers regarding concurrent forest sector issues.",
          ],
          highlights: [
            "Pioneer in Wood Science Program",
            "Scarce Resource Conservation",
            "Wood Science and Product Applications",
            "Global Sustainable Development",
            "Public Policy and Awareness",
          ],
          programs: [
            {
              name: "BSc (Hons) in Forestry",
              years: "4",
              offeredCredits: "196",
              requiredCredits: "140",
            },
            {
              name: "MSc in Forestry (mixed mode)",
              years: "1.5",
              offeredCredits: "58",
              requiredCredits: "40",
            },
            {
              name: "PhD (mixed mode)",
              years: "3",
              offeredCredits: "58",
              requiredCredits: "40",
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 2,
            },
            {
              label: "Lab",
              count: 7,
            },
            {
              label: "Support Staff",
              count: 11,
            },
          ],
          labs: [],
          faculty: {
            professor: 20,
            associateProfessor: 1,
            assistantProfessor: 2,
            lecturer: 3,
          },
          studentTeacherRatio: "8:1",
        },
      },
      {
        code: "06",
        name: "Fisheries & Marine Resource Technology Discipline",
        description:
          "Fisheries and Marine Resource Technology (FMRT) Discipline is one of the oldest and most important departments under the Life Science School of Khulna University, which started its journey in 1992, the second year of the establishment of Khulna University. The Discipline was established for better utilization and sustainable development of fisheries and marine resources in Bangladesh.",
        overview: {
          iscedCode: "0831",
          vision:
            "To be a globally recognized center of excellence in education, research and entrepreneurs for sustainable fisheries and marine resource development.",
          mission: [
            "To generate pioneer scholars through quality education in all aspects of fisheries science.",
            "To conduct innovative research to improve the fisheries sector.",
            "To establish an effective collaboration with reputed institutions at home and abroad to strengthen institutional capacity.",
            "To promote a culture of continuous learning to build up a knowledge-based community, dynamic leadership and competent civil services.",
          ],
          objectives: [
            "To provide quality education and to maintain the highest academic standard in all aspects of fisheries and marine science in line with the international standard of education.",
            "To build up high level analytical and critical thinking skills for solving emerging problems in the field of fisheries and marine science.",
            "To undertake fundamental and applied research in order to endow developed knowledge and experience to students.",
            "To enhance communication skills, leadership capacity, adaptability, and social interactions.",
            "To impart technology based and need oriented higher education befitting the age.",
            "To generate skilled manpower in order to fulfill the global demands by equitable participation.",
          ],
          highlights: [
            "Marine Resource Utilization",
            "Specialized Research Labs",
            "International Academic Standards",
            "Marine Biodiversity",
          ],
          programs: [
            {
              name: "BSc (Hons) in FMRT",
              years: "4",
              offeredCredits: "191",
              requiredCredits: "160",
            },
            {
              name: "MSc in Aquaculture",
              years: "1.5",
              offeredCredits: "58",
              requiredCredits: "40",
            },
            {
              name: "MSc in Aquatic Resource Management",
              years: "1.5",
              offeredCredits: "55",
              requiredCredits: "40",
            },
            {
              name: "MSc in Coastal and Marine Science",
              years: "1.5",
              offeredCredits: "58",
              requiredCredits: "40",
            },
            {
              name: "MSc in Fish Genetics and Biotechnology",
              years: "1.5",
              offeredCredits: "64",
              requiredCredits: "40",
            },
            {
              name: "MSc in Fish Processing and Quality Control",
              years: "1.5",
              offeredCredits: "49",
              requiredCredits: "40",
            },
            {
              name: "PhD in FMRT",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 3,
            },
            {
              label: "Lab",
              count: 7,
            },
            {
              label: "Support Staff",
              count: 12,
            },
          ],
          labs: [
            "Water Quality",
            "Nutrition",
            "Aquaculture",
            "Genetics",
            "Pathology",
          ],
          faculty: {
            professor: 17,
            associateProfessor: 4,
            assistantProfessor: 2,
            lecturer: 2,
          },
          studentTeacherRatio: "10:1",
        },
      },
      {
        code: "07",
        name: "Biotechnology and Genetic Engineering Discipline",
        description:
          "Biotechnology and Genetic Engineering (BGE) is an interdisciplinary subject that encompasses state-of-the-art methodologies, techniques, and technologies to use living organisms, components, or parts thereof, to create products and services intended for human welfare. Khulna University pioneered Biotechnology education at the tertiary level in 1995, the first of its kind in Bangladesh, and it was named the Biotechnology Discipline. Later, the Discipline was renamed as Biotechnology and Genetic Engineering Discipline in 2003.",
        overview: {
          iscedCode: "0512",
          vision:
            "Providing state-of-art knowledge and skills in the field of Biotechnology and Genetic Engineering for sustainable development of society and environment.",
          mission: [
            "To provide quality education for producing competent Biotechnology and Genetic Engineering graduates who can contribute to different sectors, including agriculture, healthcare, industry and the environment.",
            "To facilitate the development of scientists, entrepreneurs and policymakers towards nation-building programs.",
            "To disseminate knowledge and skills for the betterment of society and promote meaningful collaboration with academia, industry and research organizations across the globe.",
          ],
          objectives: [
            "To offer quality education and to maintain the highest academic standard in line with the international standard of education.",
            "To produce enthusiastic competent graduates having moral values and professional ethics for fulfilling the national and global demands.",
            "Imparting need-based state-of-the-art education and research to foster entrepreneurship among students in various application areas of Biotechnology for sustainable development.",
            "To provide solution based education with cutting edge knowledge in Biotechnology and Genetic Engineering in order to harness the latest techniques, technologies and methodologies for the graduates in the field of Agricultural (Plant and Animal) Biotechnology, Medical and Pharmaceutical Biotechnology, Microbial Biotechnology, Food Biotechnology, Industrial (bioprocess) Biotechnology and Environmental Biotechnology.",
            "Dissemination of knowledge, research findings and innovative appropriate technology to various stakeholders of the society for national development.",
          ],
          highlights: [
            "Pioneer of Biotech Education in Bangladesh",
            "Interdisciplinary Applied Sciences",
            "Multi-Sectoral Applications",
            "Research and Global Collaboration",
            "Entrepreneurship and Innovation",
          ],
          programs: [
            {
              name: "BSc (Hons) in BGE",
              years: "4",
              offeredCredits: "206",
              requiredCredits: "160",
            },
            {
              name: "Master's (coursework)",
              years: "1",
              offeredCredits: "40",
              requiredCredits: "40",
            },
            {
              name: "Master's (dissertation)",
              years: "1.5",
              offeredCredits: "48",
              requiredCredits: "41/43/45",
            },
            {
              name: "Master's (research)",
              years: "2",
              offeredCredits: "50",
              requiredCredits: "50",
            },
            {
              name: "PhD in BGE",
              years: "3-5",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 5,
            },
            {
              label: "Lab",
              count: 7,
            },
            {
              label: "Support Staff",
              count: 11,
            },
          ],
          labs: [],
          faculty: {
            professor: 13,
            associateProfessor: 3,
            assistantProfessor: 5,
            lecturer: 1,
          },
          studentTeacherRatio: "8:1",
        },
      },
      {
        code: "08",
        name: "Agrotechnology Discipline",
        description:
          "Bangladesh is an agriculture-based country and the majority of its population depends on agriculture for their livelihood. However, farmers often fail to optimize their harvest from the farm due to a lack of knowledge of modern agriculture. The Agrotechnology Discipline was established in 1996 with the vision of propelling the development of Agriculture and producing a skilled workforce in this arena.",
        overview: {
          iscedCode: "0811",
          vision:
            "Achieving excellence and leadership in teaching, research and community service to ensure food security and national development through offering advanced agricultural education.",
          mission: [
            "To provide students with educational and research experience in various agricultural branches fortified with talent in innovation, self-learning and career competitiveness.",
            "To contribute to scientific progress and environmental adaptation for socio-economic enhancement.",
          ],
          objectives: [
            "To provide advanced knowledge on sustainable agricultural production and management.",
            "To develop technologies for profitable crop and livestock production.",
            "To equip the students with modern crop protection and post-harvest management.",
            "To enrich the students with proper knowledge of SAP (Smart Agricultural Practices) to work in diverse environment.",
            "To broaden their knowledge on integrated farming and farm mechanization.",
            "To equip students for application of ICT in agriculture.",
            "To make the students ready for technology transfer.",
            "To develop positive attitude of students towards community services.",
            "To enable the students to collect, characterize and evaluate the germplasms for variety development and improvement.",
            "To develop committed graduates to profession, community, society and country.",
          ],
          highlights: [
            "Agricultural Modernization",
            "Food Security and National Development",
            "Smart Agricultural Practices (SAP)",
            "Practical Field Laboratories",
            "ICT Integration and Tech Transfer",
          ],
          programs: [
            {
              name: "BSc (Hons) in Agriculture",
              years: "4",
              offeredCredits: "214",
              requiredCredits: "161",
            },
            {
              name: "MS in Agricultural Extension and Rural Development",
              years: "1.5",
              offeredCredits: "65",
              requiredCredits: "41",
            },
            {
              name: "MS in Agronomy",
              years: "1.5",
              offeredCredits: "70",
              requiredCredits: "46",
            },
            {
              name: "MS in Animal Nutrition",
              years: "1.5",
              offeredCredits: "56",
              requiredCredits: "47",
            },
            {
              name: "MS in Genetics and Plant Breeding",
              years: "1.5",
              offeredCredits: "64",
              requiredCredits: "47",
            },
            {
              name: "MS in Horticulture",
              years: "1.5",
              offeredCredits: "80",
              requiredCredits: "47",
            },
            {
              name: "MS in Plant Pathology",
              years: "1.5",
              offeredCredits: "70",
              requiredCredits: "46",
            },
            {
              name: "MS in Entomology",
              years: "1.5",
              offeredCredits: "57",
              requiredCredits: "46",
            },
            {
              name: "PhD (mixed mode and research mode)",
              years: "3",
              offeredCredits: null,
              requiredCredits: "13",
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 2,
            },
            {
              label: "Lab",
              count: 10,
            },
            {
              label: "Support Staff",
              count: 15,
            },
          ],
          labs: [],
          faculty: {
            professor: 20,
            associateProfessor: 3,
            assistantProfessor: 2,
          },
          studentTeacherRatio: "8:1",
        },
      },
      {
        code: "10",
        name: "Environmental Science Discipline",
        description:
          "Environmental Science Discipline commenced its academic journey on 24th February 1997 with 30 students. The Discipline is the pioneer in offering undergraduate courses from the academic session 1996-1997, leading to a four-year BSc in Environmental Science degree in Bangladesh. It is committed to producing future environmental scientists with insights for the socio-economic development of the nation.",
        overview: {
          iscedCode: "0521",
          vision:
            "Achieve a healthy environment that supports robust ecosystems by and for all life forms on the earth and beyond.",
          mission: [
            "Effectively disseminate knowledge on the fundamentals of the earth and the ecosystems and their dynamism through creating skilled learners who will face the challenges of achieving sustainable development goals.",
          ],
          objectives: [
            "To promote modern, professional and technology centred higher education.",
            "To produce skilled manpower that can extract and manage resources for sustainable development of Bangladesh.",
            "To provide higher education and training services of the highest quality in accordance with international standards and with values.",
            "To carry on basic and applied research activities in different branches of knowledge.",
            "To provide modern educational research environments that will generate skilled graduates to manpower to face current challenges.",
            "To focus on knowledge as a principle driving force for development.",
          ],
          highlights: [
            "Pioneer of Environmental Degrees",
            "Sustainable Development Goals (SDGs)",
            "Coastal Zone Management",
            "Modern Educational Environments",
            "Field and Laboratory Experiments",
          ],
          programs: [
            {
              name: "BSc in Environmental Science",
              years: "4",
              offeredCredits: "176",
              requiredCredits: "140",
            },
            {
              name: "MS in Environmental Science (dissertation)",
              years: "1.5",
              offeredCredits: "64",
              requiredCredits: "40",
            },
            {
              name: "MS in Environmental Science (project)",
              years: "1.5",
              offeredCredits: "64",
              requiredCredits: "40",
            },
            {
              name: "PhD in Environmental Science",
              years: "3-5",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 2,
            },
            {
              label: "Lab",
              count: 4,
            },
            {
              label: "Support Staff",
              count: 7,
            },
          ],
          labs: [],
          faculty: {
            professor: 10,
            associateProfessor: 3,
            assistantProfessor: 5,
          },
          studentTeacherRatio: "12:1",
        },
      },
      {
        code: "11",
        name: "Pharmacy Discipline",
        description:
          "The need for pharmacists worldwide is burgeoning gradually as an integral part of the advanced healthcare system. Their role in drug discovery, development and manufacturing is indispensable. Keeping this in mind, the Pharmacy Discipline of Khulna University started its journey in 1997 under the Life Science School.",
        overview: {
          iscedCode: "0916",
          vision:
            "Achieve excellence and leadership in sustainable and innovative pharmacy education, research and practice for the wellness of society.",
          mission: [
            "Providing a high-quality pharmacy education to students who enroll for a Bachelor (Honor's) degree.",
            "Creating research facilities that enable the students to grasp the standard practices of formulation, manufacturing, quality assurance of pharmaceutical processes, new drug discovery, drug delivery and regulatory affairs.",
            "Enabling the students to assist the health sector by applying their knowledge of clinical pharmacy and creating an environment of standard patient care.",
            "Offering various co-curricular activities and environments that help to develop potential leaders ready to undertake challenges to build society.",
            "Fostering opportunities for the students to establish a close connection with alumni, international academics and employers to collaborate, address current needs and maintain an interactive relationship with the professionals.",
            "Producing graduates who can serve the community with their leadership for sustainable growth to meet the 21st century needs.",
            "To be recognized as a national and international leader in the advancement of pharmacy education and research.",
            "To assist in establishing rational use of medicine to achieve better health outcomes.",
            "To improve pharmacy practice for providing quality health services to the community members.",
            "To contribute in drug discovery and development, exploiting national resources to meet the needs of the twenty-first-century challenges.",
          ],
          objectives: [],
          highlights: [
            "Healthcare System Integration",
            "Drug Discovery and Manufacturing",
            "Advanced Analytical Instrumentation",
            "Clinical and Patient Care Excellence",
            "Strong Alumni and Professional Network",
          ],
          programs: [
            {
              name: "Bachelor of Pharmacy (Hons)",
              years: "4",
              offeredCredits: "180",
              requiredCredits: "165",
            },
            {
              name: "Master of Pharmacy (coursework)",
              years: "1",
              offeredCredits: "60",
              requiredCredits: "45",
            },
            {
              name: "Master of Pharmacy (dissertation)",
              years: "1.5",
              offeredCredits: "60",
              requiredCredits: "45",
            },
            {
              name: "PhD in Pharmacy",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 3,
            },
            {
              label: "Lab",
              count: 8,
            },
            {
              label: "Support Staff",
              count: 12,
            },
          ],
          labs: ["FTIR", "UV Spectrophotometer", "HPLC", "PCR", "Freeze dryer"],
          faculty: {
            professor: 17,
            associateProfessor: 3,
            assistantProfessor: 7,
          },
          studentTeacherRatio: "9:1",
        },
      },
      {
        code: "13",
        name: "Soil, Water and Environment Discipline",
        description:
          "BSoail,c Wkagterr oanud nEndvironment Discipline at Khulna University has both an illustrious past and significant prospects for meeting future needs. Soil Science Discipline was established in 1999 and later renamed Soil, Water and Environment Discipline (SWED) in 2017. It started offering the Bachelor of Science (BSc), Master of Science (MS) and Doctor of Philosophy (PhD) degrees in 1998, 2008 and 2013, respectively. The current name reflects the areas where the faculties and students are expected to contribute significantly to ensuring a healthy planet for living.",
        overview: {
          iscedCode: "0888",
          vision:
            "Conservation and management of soil, water and environment to achieve healthy ecosystems and ensure food, water and nutrition security for the survival of all forms of life which constitute the strategies and global initiatives of the SDGs.",
          mission: [
            "To recruit top-quality students and educate, graduate and transform them into skilled academic and research leaders in the domain of soil, plant, water and environmental sciences by offering progressive courses for the benefit of regional, national and global users and consumers.",
            "To build partnerships, research collaboration, and student-faculty exchange programs among national and international institutions for the formulation of integrated intervention appreciating present and future crises and responding to improving ecosystem services, natural resource balance and agricultural productivity in order to enhance the quality of habitat for plant, animal and human well-being.",
            "To conduct research and develop new knowledge (methods, tools, techniques, plans, framework and policy) for sustainable use of soil, plant and water resources, transfer to the end-users (farmers), share and disseminate among partners and stakeholders, make policy and implement for controlling environmental degradation and combating climate change.",
          ],
          objectives: [
            "To improve and sustain the quality of soil, water and environmental resources in natural and managed ecosystems.",
            "To enhance the agricultural productivity and sustainability through maintaining soil health and water quality.",
            "To predict, mitigate and adopt impacts of environmental and climate change on ecosystems and society.",
            "To provide science-based knowledge for improved decision-making and a better-informed citizenry.",
            "To deliver highly visible teaching, research and extension programs on the improvement, restoration and management of soil and water resources.",
          ],
          highlights: [
            "Ecosystem Security and SDGs",
            "Extensive Field and Lab Facilities",
            "Actionable Climate Adaptation",
            "Global Academic Exchange",
          ],
          programs: [
            {
              name: "BSc (Hons) in Soil, Water and Environment",
              years: "4",
              offeredCredits: "220",
              requiredCredits: "160",
            },
            {
              name: "MSc in Soil Science or Water Science (coursework)",
              years: "1",
              offeredCredits: "67",
              requiredCredits: "40",
            },
            {
              name: "MSc in Soil Science or Water Science (dissertation)",
              years: "1.5",
              offeredCredits: "83",
              requiredCredits: "40",
            },
            {
              name: "MSc in Soil Science or Water Science (project)",
              years: "1.5",
              offeredCredits: "70",
              requiredCredits: "40",
            },
            {
              name: "MSc in Soil Science or Water Science (internship)",
              years: "1.5",
              offeredCredits: "70",
              requiredCredits: "40",
            },
            {
              name: "MSc in Soil Science or Water Science (research)",
              years: "2",
              offeredCredits: "45",
              requiredCredits: "45",
            },
            {
              name: "PhD in Soil, Water and Environment",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 2,
            },
            {
              label: "Lab",
              count: 5,
            },
            {
              label: "Field Lab",
              count: 2,
            },
            {
              label: "Support Staff",
              count: 12,
            },
          ],
          labs: [],
          faculty: {
            professor: 7,
            associateProfessor: 7,
            lecturer: 3,
          },
          studentTeacherRatio: "12:1",
        },
      },
    ],
  },
  {
    name: "Arts and Humanities School",
    code: "AHS",
    location: "1st floor, Academic Building 03",
    disciplines: [
      {
        code: "14",
        name: "English Discipline",
        description:
          "English Discipline was established at Khulna University to prepare graduates with advanced proficiency in English language and literature who would be able to perform locally and globally. The Discipline was launched under the Arts and Humanities School in 1999 as the first Discipline of this school.",
        overview: {
          iscedCode: "0231",
          vision:
            "English Discipline envisions producing successive generations of future-ready graduates with mastery in English studies and global perspectives to cope with the challenges of the contemporary world and perform proactively in the ever-changing, knowledge-based society.",
          mission: [
            "To produce quality graduates in English language, linguistics and literature so that they can utilize their acquired knowledge for personal development and professional purposes.",
            "To develop human potential to its highest degree through inquisitiveness, creativity and motivation among the graduates of English Discipline.",
            "To encourage graduates to build careers in teaching, research, authorship, entrepreneurship, translation, journalism, civil service and non-government organizations.",
            "To motivate the students to contribute to sustainable social and national development through their acquired knowledge and future careers.",
            "To inculcate human, moral and ethical values in the graduates so that they can contribute to individual, social, national and global welfare irrespective of race, religion and culture.",
          ],
          objectives: [
            "To offer undergraduate and graduate programs in English language, linguistics, and literary studies to produce quality graduates in the relevant fields.",
            "To enhance students' proficiency in English language and nourish their creativity and power of literary and socio-cultural analysis so that they can develop their human potentials.",
            "To develop students' skills in reading, critiquing, and appreciating discourses to foster their creative, strategic, critical thinking, and problem-solving abilities and skills for their future career.",
            "To introduce co-curricular activities such as debate, extempore speech, visual performances, and magazine publication to develop students' social and organizational leadership.",
            "To inject motivations for a life-long learning in the graduates and enable them to become glocal citizens with enhanced intellectual, humanitarian, moral, and ethical values imperative for individual, social, and community well-being irrespective of race, religion, and culture.",
          ],
          highlights: [
            "Global Citizenship and Mastery",
            "High-Tech Language Laboratory",
            "Diversified Career Pathways",
            "Humanistic and Ethical Values",
          ],
          programs: [
            {
              name: "BA (Hons) in English",
              years: "4",
              offeredCredits: "208",
              requiredCredits: "140",
            },
            {
              name: "MA in English Literary Studies (coursework)",
              years: "1",
              offeredCredits: "133",
              requiredCredits: "40",
            },
            {
              name: "MA in English Literary Studies (dissertation)",
              years: "1.5",
              offeredCredits: "133",
              requiredCredits: "40",
            },
            {
              name: "MA in English Literary Studies (research)",
              years: "2",
              offeredCredits: "133",
              requiredCredits: "45",
            },
            {
              name: "MA in English Language Teaching (coursework)",
              years: "1",
              offeredCredits: "133",
              requiredCredits: "40",
            },
            {
              name: "MA in English Language Teaching (dissertation)",
              years: "1.5",
              offeredCredits: "133",
              requiredCredits: "40",
            },
            {
              name: "MA in English Language Teaching (research)",
              years: "2",
              offeredCredits: "133",
              requiredCredits: "45",
            },
            {
              name: "PhD in English (full time)",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
            {
              name: "PhD in English (part time)",
              years: "4",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 3,
            },
            {
              label: "Lab",
              count: 1,
            },
            {
              label: "Support Staff",
              count: 4,
            },
          ],
          labs: ["Language Lab"],
          faculty: {
            professor: 11,
            associateProfessor: 7,
            lecturer: 4,
          },
          studentTeacherRatio: "18:1",
        },
      },
      {
        code: "19",
        name: "Bangla Discipline",
        description:
          "Bangla Discipline fulfilled the long-awaited need for scholarly study of the Bangla language and literature in the Southern part of Bangladesh. The Discipline started its journey ceremonially in Khulna University from the 2010-2011 sessions to promote research and creativity in our mother tongue.",
        overview: {
          iscedCode: "0232",
          vision:
            "To make Bangla Discipline a centre of excellence in research and teaching-learning on literature, language and culture.",
          mission: [
            "To achieve the highest possible standards of teaching and research in Literature by providing a high quality of education that will allow graduates to be active, productive, engaged members of society with local, national and international levels.",
            "To prepare students as successful professionals for employment in the vast array of Culture, Language and Literature.",
            "To patronize education and research in Bangla language and literary studies essential and relevant to the needs and perspectives of the contemporary time.",
            "To achieve personal academics by use of modern educational technology in secondary and tertiary level, independent thought, collegial exchange of ideas and high ethical standards.",
            "To enhance the cognitive, creative and leadership skills of the students.",
          ],
          objectives: [
            "All students obtaining certified degrees from Bangla literature should be well trained in literary concepts. However, to be effective and productive readers, researchers and analysts, students need to master a variety of skills that go beyond course content alone.",
            "Knowledge and understanding.",
            "Analytical and creative skills.",
            "Values, attitudes and leadership.",
          ],
          highlights: [
            "South-western Hub of Bengali Culture",
            "Excellence in Literature and Linguistics",
            "Comprehensive Skills Framework",
            "Modern Educational Technology",
            "Research and Ethical Standards",
          ],
          programs: [
            {
              name: "BA (Hons) in Bangla",
              years: "4",
              offeredCredits: "170",
              requiredCredits: "140",
            },
            {
              name: "MA in Bangla (coursework)",
              years: "1",
              offeredCredits: "58",
              requiredCredits: "40",
            },
            {
              name: "MA in Bangla (dissertation)",
              years: "1.5",
              offeredCredits: "73",
              requiredCredits: "40",
            },
            {
              name: "MA in Bangla (research)",
              years: "2",
              offeredCredits: "50",
              requiredCredits: "50",
            },
            {
              name: "PhD in Bangla",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 4,
            },
            {
              label: "Support Staff",
              count: 4,
            },
          ],
          labs: [],
          faculty: {
            professor: 3,
            associateProfessor: 5,
            assistantProfessor: 2,
            lecturer: 4,
          },
          studentTeacherRatio: "21:1",
        },
      },
      {
        code: "27",
        name: "History & Civilization Discipline",
        description:
          "In the era of Post-Truth, studying history has become an overriding necessity for modern university graduates. History and Civilization Discipline is one of the newest Disciplines of Khulna University, which aims to promote the study and research of local and global history. The academic activities of the Discipline started in session 2016-2017.",
        overview: {
          iscedCode: "0222",
          vision:
            "History and Civilization Discipline aspires to obtain a unique position in studying national and international history with a view to becoming the leading entity in the field of history and civilization studies in Bangladesh. The program emphasizes nurturing academic and civic values, patriotism as well as intellectual exercise through historical analysis, research and the creation of new knowledge.",
          mission: [
            "History, being a multidimensional branch of knowledge, adopts a multidisciplinary approach to enable students to achieve a sound knowledge of society, economy, culture and politics not only from the past-based information but also from the knowledge of reconstructed present, paving the way for studying the future. The major strength of this program lies in its ability to help students acquire knowledge of national glories and failures, which would, in turn, create in them a sense of patriotism that is inevitable for personal, national and international progress. This civic and intellectual promotion will be ensured through description, analysis and research of history. Implementation of theory and fieldwork-based learning processes will ensure the creation of new knowledge that Khulna University strives to achieve.",
          ],
          objectives: [
            "To provide students with the basic historical knowledge and the subject matter of history.",
            "To conduct education and research in the field of local, regional, national and international history.",
            "To equip students in order to reconstruct, deconstruct and conserve the past events in the light of realistic, formal, expressive, and pragmatic approaches.",
            "To build the future history professional at national and international level.",
            "To create a well competitive setting where the students can sharpen their arguments from various discourses in political, economic, social, cultural, public, visual, global, environmental, oral, archaeological, and architectural and women's history.",
          ],
          highlights: [
            "Post-Truth Analytical Training",
            "Multidisciplinary Historical Study",
            "Civic Values and Patriotism",
            "Theory and Fieldwork Integration",
            "Creative Historical Analysis",
          ],
          programs: [
            {
              name: "BA (Hons) in History",
              years: "4",
              offeredCredits: "178",
              requiredCredits: "140",
            },
            {
              name: "MA in Bengal and South Asian History (coursework)",
              years: "1",
              offeredCredits: "72",
              requiredCredits: "40",
            },
            {
              name: "MA in Bengal and South Asian History (dissertation)",
              years: "1.5",
              offeredCredits: "92",
              requiredCredits: "40",
            },
            {
              name: "MA in Art, Architecture and Archaeological History (coursework)",
              years: "1",
              offeredCredits: "84",
              requiredCredits: "40",
            },
            {
              name: "MA in Art, Architecture and Archaeological History (dissertation)",
              years: "1.5",
              offeredCredits: "104",
              requiredCredits: "40",
            },
            {
              name: "MA in International History (coursework)",
              years: "1",
              offeredCredits: "84",
              requiredCredits: "40",
            },
            {
              name: "MA in International History (dissertation)",
              years: "1.5",
              offeredCredits: "104",
              requiredCredits: "40",
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 2,
            },
            {
              label: "Support Staff",
              count: 6,
            },
          ],
          labs: [],
          faculty: {
            associateProfessor: 3,
            assistantProfessor: 7,
            lecturer: 1,
          },
          studentTeacherRatio: "19:1",
        },
      },
    ],
  },
  {
    name: "Social Science School",
    code: "SSS",
    location: "2nd floor, Academic Building 03",
    disciplines: [
      {
        code: "15",
        name: "Economics Discipline",
        description:
          "Economics Discipline started its journey in 1999 by offering a four-year Bachelor of Social Science (BSS) Honor's in Economics program. It is widely recognized as one of the top Economics Disciplines in Bangladesh that produces quality graduates. The Discipline currently offers one Bachelor's and two Master's degrees.",
        overview: {
          iscedCode: "0311",
          vision:
            "To establish Economics Discipline as a center of excellence in teaching, learning, research, industry-academia linkage, leadership and community service.",
          mission: [
            "To produce quality graduates eager and prepared to solve economic problems using their theoretical and applied knowledge.",
            "To help students become competent economics graduates equipped with solid theoretical and research-based knowledge regarding cutting-edge issues, fortified with talent in innovation, self-learning and career competitiveness.",
            "To prepare graduates for fast-changing global economic affairs and to achieve socio-economic enhancement along with sustainable development.",
            "To equip students with diverse knowledge and skills necessary to achieve their goals, including preparation for higher studies in economics and related fields.",
            "To develop a collaborative learning environment and prioritize solo cognitive development of the learner so that they obtain necessary knowledge, values and expertise in their prospective professional premises.",
          ],
          objectives: [
            "To offer outcome-based education through blended teaching method focusing knowledge on multifarious economic and social issues.",
            "To acquaint students with the economy in which they live and provide them with an understanding of how economics relate to other branches of social science.",
            "To deliver quality teaching that substantially helps in promoting cognitive development and building strong ethical foundation among the students.",
            "To develop scholarship in academia inspired by the heritage of classical, Keynesian and recent time economic thoughts.",
            "To develop professional competence among students for meeting job market demand.",
          ],
          highlights: [
            "Industry-Academia Linkage",
            "Blended Outcome-Based Learning",
            "Job Market Competence",
          ],
          programs: [
            {
              name: "BSS (Hons) in Economics",
              years: "4",
              offeredCredits: "212",
              requiredCredits: "140",
            },
            {
              name: "MSS in Economics (coursework)",
              years: "1",
              offeredCredits: "71",
              requiredCredits: "40",
            },
            {
              name: "MSS in Economics (dissertation)",
              years: "1.5",
              offeredCredits: "88",
              requiredCredits: "40",
            },
            {
              name: "MSS in Economics (project or internship)",
              years: "1.5",
              offeredCredits: "79",
              requiredCredits: "40",
            },
            {
              name: "MSS in Economics (research)",
              years: "2",
              offeredCredits: "45",
              requiredCredits: "45",
            },
            {
              name: "Master of Development and Policy Studies (coursework)",
              years: "1.5",
              offeredCredits: "84",
              requiredCredits: "42",
            },
            {
              name: "Master of Development and Policy Studies (dissertation)",
              years: "1.5",
              offeredCredits: "99",
              requiredCredits: "42",
            },
            {
              name: "Master of Development and Policy Studies (project)",
              years: "1.5",
              offeredCredits: "90",
              requiredCredits: "42",
            },
            {
              name: "Master of Development and Policy Studies (internship)",
              years: "1.5",
              offeredCredits: "90",
              requiredCredits: "42",
            },
            {
              name: "PhD in Economics",
              years: "3-4",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 4,
            },
            {
              label: "Lab",
              count: 1,
            },
            {
              label: "Support Staff",
              count: 5,
            },
          ],
          labs: [],
          faculty: {
            professor: 7,
            associateProfessor: 4,
            assistantProfessor: 5,
            lecturer: 1,
          },
          studentTeacherRatio: "15:1",
        },
      },
      {
        code: "16",
        name: "Sociology Discipline",
        description:
          "Sociology Discipline began its journey under the Social Science School at Khulna University in 2002. On November 2, 2003, the Discipline started offering its undergraduate program in Sociology. It took a step further by introducing the Master's program in Sociology in 2009 and the Master of Population and Gender Studies program in 2015.",
        overview: {
          iscedCode: "0314",
          vision:
            "The program's vision is to generate academic excellence with theoretical and pragmatic knowledge in sociology, providing outcome-based education and innovating sociological problem-solving methods to meet changing regional and global needs.",
          mission: [
            "The programs are devoted to equipping students with a sound academic foundation on sociology and related subjects that will help them to think logically, communicate meaningfully, act resourcefully and live ethically. Moreover, the program emphasizes the scientific, interpretive, and critical skills in sociology needed to conduct methodologically rigorous, theoretically sound and multifaceted analyses of human social phenomena and reality at both national and international levels.",
          ],
          objectives: [
            "To embed and broaden the sociological imagination and nurture the capacity to apply theoretical perspectives of Sociology in interpreting social problems and issues and to come up with theoretically recognized and practical oriented policy implications.",
            "To cultivate the ability to deal with social phenomena by exploring and evaluating their subjective intricacies and backing them up with quantifiable empirical evidences as per requirement.",
            "To substantiate graduates with appropriate up to the minute tools and trainings to reciprocate with the demands of the wide spectrum of both qualitative and quantitative social research methods and to enable them to make the best out of their learned sets of skills.",
            "To provide a wholesome teaching-learning experiences which in turn would encourage freshers or graduates to facilitate inclusiveness and to embark on scholarly expeditions filled with compassion and empathy toward the peripheral cohorts.",
            "To create an enabling academic environment where the freshers sharpen their arguments from many perspectives with academically sound and scholarly proven evidence to be future leaders or entrepreneurs both national and international levels.",
          ],
          highlights: [
            "Social Situation Analysis",
            "Specialized Population and Gender Studies",
            "Sociological Imagination and Policy",
            "Quantifiable Empirical Methods",
            "Inclusive and Empathetic Environment",
          ],
          programs: [
            {
              name: "BSS (Hons) in Sociology",
              years: "4",
              offeredCredits: "174.5",
              requiredCredits: "140",
            },
            {
              name: "MSS in Sociology (coursework)",
              years: "1",
              offeredCredits: "67",
              requiredCredits: "40",
            },
            {
              name: "MSS in Sociology (dissertation, project or internship)",
              years: "1.5",
              offeredCredits: "77/68/68",
              requiredCredits: "40",
            },
            {
              name: "MSS in Sociology (research)",
              years: "2",
              offeredCredits: "45",
              requiredCredits: "45",
            },
            {
              name: "Master of Population and Gender Studies (coursework)",
              years: "1",
              offeredCredits: "67",
              requiredCredits: "42",
            },
            {
              name: "Master of Population and Gender Studies (dissertation, project or internship)",
              years: "1.5",
              offeredCredits: "82/73/73",
              requiredCredits: "42",
            },
            {
              name: "PhD in Sociology",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 3,
            },
            {
              label: "Lab",
              count: 1,
            },
            {
              label: "Support Staff",
              count: 6,
            },
          ],
          labs: [],
          faculty: {
            professor: 8,
            associateProfessor: 6,
            assistantProfessor: 7,
            lecturer: 2,
          },
          studentTeacherRatio: "10:1",
        },
      },
      {
        code: "21",
        name: "Development Studies Discipline",
        description:
          "Development Studies Discipline is the 21st Discipline of Khulna University, which started functioning under the Social Science School. In 2011, Khulna University launched a Bachelor's program in Development Studies after Dhaka University in Bangladesh to cater to the growing demand for human resource experts in development affairs.",
        overview: {
          iscedCode: "0388",
          vision:
            "Development Studies Discipline intends to see the world with equal opportunities for all in respect of the access to resources, human rights, freedom and dignity through which the true meaning of development is realised by excelling in teaching and research on doing development.",
          mission: [
            "To create future development leaders of the nation who will make a difference through the undertaking of people-centred development.",
            "To provide pragmatic, productive and creative learning to its students with a view to bringing about changes in people's lives through socio economic transformation of communities.",
            "To provide high-quality and multidisciplinary research outputs on matters related to development through collaboration across borders and disseminating the findings of such research and studies to pertinent stakeholders and scientific community for creating policy level impact.",
            "To engage in advocacy and social mobilisation to influence the policy makers to bring and initiate changes for development at all levels to foster inclusive development.",
            "To make all sorts of efforts in making its graduates socially responsible with highest ethical standards and human values.",
          ],
          objectives: [
            "To provide teaching-learning activities to students for profound understanding and critical thinking of the theories and practices of development across the world and factors that are associated with the development process of a country.",
            "To identify and analyze the community needs, design appropriate development interventions, undertake development programs and generate credible outcomes for the communities and the societies through cutting-edge research.",
            "To engage students in critical inquiry of the contexts of the society and show creativity in suggesting tailor-made practical solutions to development challenges for sustainable and inclusive development at home and around the globe.",
            "To train the students on technical proficiency in addressing the most pressing social, political, economic, and environmental issues in a real-world setting.",
            "To help students to be capable and confident development professional with high moral standards; a genuine team player who embrace and respect others' opinion and at the same time, able to take part in pitching, communicating and suggesting own ideas.",
          ],
          highlights: [
            "Pioneer Development Education",
            "Human Rights and Equal Opportunity",
            "People-Centered Transformations",
            "Real-World Setting Training",
            "Collaborative Global Research",
          ],
          programs: [
            {
              name: "BSS (Hons) in Development Studies",
              years: "4",
              offeredCredits: "164",
              requiredCredits: "140",
            },
            {
              name: "Master of Development Studies (dissertation)",
              years: "1.5",
              offeredCredits: "78",
              requiredCredits: "48",
            },
            {
              name: "Master of Development Studies (internship)",
              years: "1.5",
              offeredCredits: "72",
              requiredCredits: "43",
            },
            {
              name: "Master of Development Studies (coursework)",
              years: "1",
              offeredCredits: "66",
              requiredCredits: "41",
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 3,
            },
            {
              label: "Lab",
              count: 1,
            },
            {
              label: "Support Staff",
              count: 5,
            },
          ],
          labs: [],
          faculty: {
            associateProfessor: 6,
            assistantProfessor: 8,
            lecturer: 2,
          },
          studentTeacherRatio: "16:1",
        },
      },
      {
        code: "26",
        name: "Mass Communication & Journalism Discipline",
        description:
          "BThae cMkasgs Croomumnundication and Journalism (MCJ) Discipline is one of the leading centers in the Southern part of Bangladesh for teaching-learning and research in the field of communication, mass media and culture. The Discipline started its journey with a four-year Honor's Program under the faculty of Social Sciences on 21st December 2015.",
        overview: {
          iscedCode: "0321",
          vision:
            "The vision of the Discipline is to encourage a free and balanced flow of information, opinion and entertainment across all communication networks and to create a discerning and democratic society.",
          mission: [
            "The mission of the Discipline is to provide with empirical knowledge and skills through theoretical and practical education and conduct research in communication and media studies to prepare students capable of serving the relevant national and international sectors.",
          ],
          objectives: [
            "To offer quality education and conduct research in the field of communication, media, and journalism through various programs, such as Bachelor, Masters and PhD, which will contribute to human communication, journalism, sustainable media management, digital media industry, and development resources.",
            "To provide professionals with up-to-the-minute knowledge and skill fit for fulfilling national and global demand for media sector of 21st century.",
            "To boost the intellectual ability, creative & practical skills to the learner require for journalism, sustainable information management, media industry, and communication and development resources.",
            "To conduct advance research in the field of development communication and digital media and new media for knowledge generation.",
            "To carry out need based research, and technology development with outreach activities and technology transfer.",
            "To contribute to human communication and a friendly environment in respect of SDGs and the 4th industrial revolution through research and information generation.",
            "To create awareness among the public and policy makers regarding simultaneous pro-people media sector.",
            "To give knowledge which is needed to work in Media Industry with theoretical and practical expertise among the students on the basis of mass media, communication and journalism.",
            "To supply excellence in communication and journalism education to face the challenges of contemporary world.",
          ],
          highlights: [
            "Media and Culture Hub",
            "Democratic Flow of Information",
            "Up-to-the-Minute Skills",
            "Development Communication Focus",
            "SDG and Industry Integration",
          ],
          programs: [
            {
              name: "BSS (Hons) in MCJ",
              years: "4",
              offeredCredits: "179",
              requiredCredits: "140",
            },
            {
              name: "Master of MCJ (coursework)",
              years: "1",
              offeredCredits: "83",
              requiredCredits: "43",
            },
            {
              name: "Master of MCJ (dissertation)",
              years: "1.5",
              offeredCredits: "99",
              requiredCredits: "43",
            },
            {
              name: "Master of MCJ (project)",
              years: "1.5",
              offeredCredits: "89",
              requiredCredits: "43",
            },
            {
              name: "Master of MCJ (internship)",
              years: "1.5",
              offeredCredits: "89",
              requiredCredits: "43",
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 3,
            },
            {
              label: "Lab",
              count: 1,
            },
            {
              label: "Support Staff",
              count: 4,
            },
          ],
          labs: [],
          faculty: {
            associateProfessor: 3,
            assistantProfessor: 9,
            lecturer: 2,
          },
          studentTeacherRatio: "15:1",
        },
      },
    ],
  },
  {
    name: "Fine Arts School",
    code: "FAS",
    location: "3rd floor, Academic Building 03",
    disciplines: [
      {
        code: "22",
        name: "Drawing & Painting Discipline",
        description:
          "The Institute of Fine Arts at Khulna University was established on 22 March 2009 through the incorporation of Khulna Art College. This institution builds on a century-long tradition of art education in the region. Its origins trace back to 1904, when Shashi Bhushan Paul founded the Masheshwarpasha School of Arts in the village of Masheshwarpasha on the bank of the Bhairab River. As the first art school in Bengal, it focused exclusively on drawing and painting. The institution later became Khulna Art College and is now recognized as the Fine Arts School at Khulna University. Drawing and painting have remained central to the curriculum since its inception. The four-year Bachelor of Fine Arts in Drawing and Painting (Honors) program began in 2009-2010, followed by the Master of Fine Arts in Drawing and Painting (MFA) program in 2015-2016.",
        overview: {
          iscedCode: "0213",
          vision:
            "Our vision is to establish a strong, helpful and sustainable current Fine Arts, working together to produce the future artists and art educators of our country. The Bachelor of the Drawing and Painting program at the University of Khulna aspires to prepare students for the professional creation, practice, study. In this Discipline criticism and teaching of visual arts in a context that emphasizes cultural diversity, creative activity, research, liberal education, public engagement, and technical innovation.",
          mission: [
            "We are dedicated to making advance in drawing and painting through the creative study of innovative and meaningful work. The Program aims at preserving the past as well as striving to define the future of artistic traditions. It is committed to exploring the inter-relationships between Drawing and Painting Discipline and the other disciplines as multidisciplinary activities.",
            "Strengthen and develop the fine arts sector in our country, using the network as a platform for collegiate work locally, nationally and internationally.",
            "Provide, within a board based curriculum, excellent professional and moderate arts degree programs which combine creative development in an artistic discipline with career preparation through individualized instruction.",
            "Offer ethnically inspiring opportunities to all students of the sector and regional communities.",
            "Be recognized as the major regional arts resource through creative and academic excellence in artistic performance, productions, exhibitions and technology.",
          ],
          objectives: [
            "To enrich learners' minds and intellect to nourish their attitudes and inspire them to exercise discipline in their psychological world and activities.",
            "To provide needs-oriented education and up-to-date knowledge in Drawing and Painting.",
            "To motivate students to observe an aesthetic life; encourage them in the pursuit of arts and help them become experts as they obtain the required skills.",
            "To play an effective role in resisting weak practices among young people through the cultivation of disciplined intellectual and cultural exercises.",
            "To build consciousness regarding the interdependence of a variety of subjects in Visual Arts and creating distinctive individual features within Fine Arts contexts.",
            "To enhance the ability to recognize, appreciate and articulate concepts.",
            "To experiment with the use of modernist perception and thoughts.",
          ],
          highlights: [
            "Foundation of Fine Arts",
            "Cultural Diversity and Innovation",
            "Hands-on Studio Practice",
            "Regional Art Resource",
          ],
          programs: [
            {
              name: "BFA (Hons) in Drawing and Painting",
              years: "4",
              offeredCredits: "158",
              requiredCredits: "140",
            },
            {
              name: "MFA in Drawing and Painting (coursework)",
              years: "2",
              offeredCredits: "63",
              requiredCredits: "60",
            },
            {
              name: "MFA in Drawing and Painting (dissertation)",
              years: "2",
              offeredCredits: "63",
              requiredCredits: "60",
            },
          ],
          facilities: [
            {
              label: "Studio",
              count: 5,
            },
            {
              label: "Support Staff",
              count: 4,
            },
          ],
          labs: [],
          faculty: {
            associateProfessor: 4,
            assistantProfessor: 4,
            lecturer: 2,
          },
          studentTeacherRatio: "10:1",
        },
      },
      {
        code: "23",
        name: "Printmaking Discipline",
        description:
          "The Printmaking Discipline at Khulna University started its academic activities in the session 2009-2010 by introducing an undergraduate program that offered a Bachelor of Fine Arts (Honor's) degree in Printmaking and from the session 2016-2017, it introduced MFA (Master's) in Printmaking program. The undergraduate program is designed for four years and the graduate program is designed for a period of two years. The curriculum of the Discipline has been framed by blending traditional and modern theory courses. It emphasizes the exploration of endless creative and technical possibilities in traditional and modern Art. The Discipline provides technical inductions for traditional and modern printmaking, including Relief, Intaglio Planography, Stencil and digital processes. The Discipline is striving continuously to ensure quality education for Fine Arts students in Bangladesh.",
        overview: {
          iscedCode: "0213",
          vision:
            "Producing knowledge and achieving professional aptitude in an artistic framework that leads the integrated endeavors toward developing a creative environment in printmaking across the world.",
          mission: [
            "Provides professional education and creates opportunities for creative exploration using the most advanced printmaking techniques.",
            "Learners are enriched through a wide range of conversion and collaboration of conventional and unconventional printmaking media.",
            "Produces critical and competent graduates who implement printmaking techniques for the development of the creative world.",
            "Learners are enriched through a wide range of conversations and collaborations on technologies and techniques, principles of aesthetics, and basic knowledge of arts and humanities as well as social science.",
          ],
          objectives: [
            "To gain a comprehensive understanding of Printmaking, from past to the present, and its implications for personal expression.",
            "To build knowledge and appreciation of printmaking as an art language in cultural and historical contexts.",
            "To explore individual creativity and artistic proficiency in Printmaking.",
            "To encourage artistic creativity and invention that is based on intellectual, conceptual, and psychological principles.",
            "To analyze knowledge and skills in the use of basic tools, techniques, and processes sufficient to work from concept to finished product. This includes knowledge of basic materials and technical procedures such as intaglio, relief, lithography, silkscreen, and digital processes.",
          ],
          highlights: [
            "Blended Artistic Curriculum",
            "Traditional and Digital Intaglio",
            "Creative Exploration and Possibilities",
            "Collaborative Media Conversion",
            "Professional Art Studios",
          ],
          programs: [
            {
              name: "BFA (Hons) in Printmaking",
              years: "4",
              offeredCredits: "176",
              requiredCredits: "140",
            },
            {
              name: "Master's (coursework)",
              years: "2",
              offeredCredits: "69",
              requiredCredits: "60",
            },
            {
              name: "Master's (dissertation)",
              years: "2",
              offeredCredits: "69",
              requiredCredits: "60",
            },
            {
              name: "Master's (research)",
              years: "2",
              offeredCredits: "69",
              requiredCredits: "60",
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 2,
            },
            {
              label: "Lab",
              count: 3,
            },
            {
              label: "Support Staff",
              count: 5,
            },
          ],
          labs: ["Intaglio", "Planography", "Advanced Printmaking"],
          faculty: {
            professor: 1,
            associateProfessor: 2,
            assistantProfessor: 3,
            lecturer: 4,
          },
          studentTeacherRatio: "9:1",
        },
      },
      {
        code: "24",
        name: "Sculpture Discipline",
        description:
          "Sculpture Discipline is one of the three Disciplines under the Fine Arts School of Khulna University, and it began its academic activities under the Institute of Fine Arts in 2010. Sculpture is the powerful medium in three dimensional art of Fine Arts from the very beginning in the history of art. A four-year Bachelor of Fine Arts (Honor's) in Sculpture program was introduced in the academic year 2009-2010, and a two-year Master of Fine Arts (MFA) in Sculpture program was introduced in the 2016-2017 academic year. Sculpture Discipline embraced the OBE curriculum from the 2022-2023 session for Bachelor and Master programs.",
        overview: {
          iscedCode: "0213",
          vision:
            "The Sculpture Discipline will lead in promoting the sculpting and visual arts by fostering critical and creative thinking, artistic expression, effective communication, cultural awareness and social engagement. This Discipline seeks to become an international model in the field of sculpture and visual arts through research that promotes positive and sustainable changes in the global community.",
          mission: [
            "To provide technical skills and to recognize, appreciate, and articulate concepts and experiences across various mediums of sculpture. It will also help to build an affiliation between academicians in this field and professionals to ensure quality education. The Discipline will strive to be at the forefront of developing contemporary aesthetics, thoughts and practices. By organizing various national and international collaborative art exhibitions, workshops, seminars, art camps, and conferences, the Discipline will provide opportunities for sharing creative thoughts. Most importantly, the Discipline will provide an environment of collaborative research and interdisciplinary learning.",
          ],
          objectives: [
            "To build consciousness regarding the interdependence of a variety of subjects in the fine arts and create distinctive individual features within educational contexts.",
            "To experiment with the use of contextual perception and thoughts for humankind.",
            "To preserve folk tradition, culture, heritage, the history of liberation war 1971 through research.",
            "To build the future leadership and entrepreneurship at national and international level.",
            "To provide necessary education for the students so that they can make themselves as successful artists and professionals.",
          ],
          highlights: [
            "Three-Dimensional Fine Arts",
            "Outcome-Based Art Education",
            "National and Global Art Camp",
            "Preservation of Heritage",
            "Creative Visual Expression",
          ],
          programs: [
            {
              name: "BFA (Hons) in Sculpture",
              years: "4",
              offeredCredits: "172",
              requiredCredits: "140",
            },
            {
              name: "Master's (coursework)",
              years: "2",
              offeredCredits: "64",
              requiredCredits: "60",
            },
            {
              name: "Master's (dissertation)",
              years: "2",
              offeredCredits: "64",
              requiredCredits: "60",
            },
            {
              name: "Master's (MI)",
              years: "2",
              offeredCredits: "64",
              requiredCredits: "60",
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 2,
            },
            {
              label: "Studio",
              count: 2,
            },
            {
              label: "Support Staff",
              count: 2,
            },
          ],
          labs: [],
          faculty: {
            associateProfessor: 3,
            assistantProfessor: 4,
            lecturer: 1,
          },
          studentTeacherRatio: "14:1",
        },
      },
    ],
  },
  {
    name: "Law School",
    code: "LAW",
    location: "Shirley Islam Library",
    disciplines: [
      {
        code: "28",
        name: "Law Discipline",
        description:
          "Law Discipline started its academic activities on January 1, 2017, with 40 students, 01 professor and 02 lecturers. This Discipline was established under the name Law and Justice Discipline which was later renamed Law Discipline in 2018.",
        overview: {
          iscedCode: "0421",
          vision:
            "Nourishes the creativity dormant in the students to prepare excellent legal minds and professionals. The Discipline aims to prepare its graduates to serve the national and global fields by utilizing their excellent thinking, integrity and a sense of professionalism so that they can build a world of equality and justice and keep their signature in the development of Law.",
          mission: [
            "To follow an outcome-based curriculum along with a blended teaching style by combining juridical knowledge and cognitive, social, personal and professional skills altogether.",
            "To develop a collaborative learning environment as well as prioritize the cognitive development of the learner so that they can achieve the necessary knowledge, values and skills in their professional fields.",
            "To build the pathway to a solid tradition of service in various fields ranging from national to global level.",
            "To develop scholarship in the academia inspired by the age-old tradition of scholarly relation.",
            "To foster a diverse and inclusive legal and interdisciplinary study facility.",
          ],
          objectives: [
            "To provide students with the basic theoretical knowledge and principles of law.",
            "To develop a worldview in legal arena in the field of research.",
            "To create an awareness of the justice and equality to the community.",
            "To build the future leadership at national and international level.",
            "To create a healthy competitive environment where the students can sharpen their arguments from various discourses in legal and related fields.",
          ],
          highlights: [
            "Outcome-Based Jurisprudence",
            "Equality and Justice Vision",
            "Blended Skill Integration",
            "Diverse and Inclusive Facilities",
            "Sharp Argumentative Training",
          ],
          programs: [
            {
              name: "Bachelor of Laws, LLB (Hons)",
              years: "4",
              offeredCredits: "170",
              requiredCredits: "146",
            },
            {
              name: "Master of Laws, LLM (coursework)",
              years: "1",
              offeredCredits: "76",
              requiredCredits: "40",
            },
            {
              name: "Master of Laws, LLM (dissertation)",
              years: "1.5",
              offeredCredits: "94",
              requiredCredits: "50",
            },
            {
              name: "PhD in Law (full time)",
              years: "3",
              offeredCredits: null,
              requiredCredits: null,
            },
            {
              name: "PhD in Law (part time)",
              years: "4",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 3,
            },
            {
              label: "Support Staff",
              count: 4,
            },
          ],
          labs: [],
          faculty: {
            professor: 1,
            associateProfessor: 2,
            assistantProfessor: 9,
            lecturer: 2,
          },
          studentTeacherRatio: "14:1",
        },
      },
    ],
  },
  {
    name: "Education School",
    code: "EDU",
    location: "1st floor, Professor Dr. Golam Rahman Administrative Building",
    disciplines: [
      {
        code: "29",
        name: "Education Discipline",
        description:
          "The Education Discipline at Khulna University was established in 2015 under the name Institute of Education and Research (IER). Following the resolutions of the 179th meeting of the Academic Council and the 221st meeting of the Syndicate of Khulna University, the institute was officially renamed as the Education Discipline in 2022. The Education Discipline became the twenty-ninth discipline of Khulna University, with its academic activities beginning in 2017 through the introduction of a one-year Post-Graduate Diploma in Education (PGDEd) and a one-and-a-half-year Master of Education (MEd) program. The undergraduate program commenced in January 2019 with the launch of the four-year Bachelor of Education (Honours) degree. From 2024, the Education Discipline has been offering the one-and-a-half-year Master of Education (MEd) program under an Outcome-Based Education (OBE) curriculum. At present, the Education Discipline also provides opportunities for pursuing PhD studies.",
        overview: {
          iscedCode: "0111",
          vision:
            "To advance the education system of Bangladesh by developing skilled professionals in different fields of education.",
          mission: [
            "To increase the teaching-learning quality of teachers.",
            "To develop teaching-learning skills of prospective teachers.",
            "To develop a positive and confident attitude toward teaching.",
            "To progress education by amalgamating technology and modern ways of teaching-learning with the existing system.",
            "To organize conferences, workshops and seminars on education to meet the relevant national needs.",
          ],
          objectives: [
            "To enhance the teaching-learning quality of the students.",
            "To develop a positive and confident attitude toward teaching-learning among graduates.",
            "To empower students to undertake further studies in multi-disciplinary areas.",
            "To promote the adoption of modern technology and techniques in existing teaching-learning practices.",
            "To enable the students to be competitive in the national as well as international arena.",
            "To facilitate the students to conduct research for the development of education.",
          ],
          highlights: [
            "Comprehensive Teacher Training",
            "Blended Learning and Pedagogy",
            "Advanced Practical Laboratories",
            "Technology and Modern Methods",
            "Research-Driven Education",
          ],
          programs: [
            {
              name: "Bachelor of Education (Hons)",
              years: "4",
              offeredCredits: "236",
              requiredCredits: "160",
            },
            {
              name: "Master of Education (dissertation)",
              years: "1.5",
              offeredCredits: "123.5",
              requiredCredits: "40",
            },
            {
              name: "Post-Graduate Diploma in Education (PGDEd)",
              years: "1",
              offeredCredits: null,
              requiredCredits: null,
            },
            {
              name: "Master of Education (Professional)",
              years: "1.5",
              offeredCredits: null,
              requiredCredits: "40",
            },
            {
              name: "PhD",
              years: "4",
              offeredCredits: null,
              requiredCredits: null,
            },
          ],
          facilities: [
            {
              label: "Classroom",
              count: 2,
            },
            {
              label: "Support Staff",
              count: 3,
            },
          ],
          labs: ["Micro Teaching and Simulation Lab", "ICT Lab"],
          faculty: {
            professor: 1,
            associateProfessor: 2,
            assistantProfessor: 5,
          },
          studentTeacherRatio: "25:1",
        },
      },
    ],
  },
];
