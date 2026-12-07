import { QuizQuestionType } from "../../../generated/prisma/client";

export interface IQuiz {
  title: string;
  description?: string;
  instructions?: string;
  startAt: Date | string;
  endAt: Date | string;
  durationMinutes?: number;
  maxAttempts?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
}

export interface IQuizQuestionOption {
  optionText: string;
  isCorrect?: boolean;
  displayOrder?: number;
}

export interface IQuizQuestion {
  questionText: string;
  type: QuizQuestionType;
  marks: number;
  displayOrder?: number;
  isRequired?: boolean;
  options: IQuizQuestionOption[];
}
