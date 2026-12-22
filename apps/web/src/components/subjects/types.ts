import type {
  BaziSummary,
  RankStrategy,
  SelectionMode,
  SubjectAnalysis,
  SubjectCombination,
  SubjectId,
  SubjectRecommendationResult,
} from '@holiday/shared/subjects';

export type {
  BaziSummary,
  RankStrategy,
  SelectionMode,
  SubjectAnalysis,
  SubjectCombination,
  SubjectId,
  SubjectRecommendationResult,
};

export interface ExamCell {
  score: string;
  rank: string;
}

export interface MajorGroupOption {
  id: string;
  name: string;
  discipline: string;
  careers?: string;
}

export interface SubjectsDraft {
  mode: SelectionMode;
  firstChoice: 'physics' | 'history';
  rankStrategy: RankStrategy;
  defaultCount: string;
  targets: string[];
  cells: Record<string, ExamCell[]>;
  examCount: number;
  birthDate: string;
  birthHour: string;
}
