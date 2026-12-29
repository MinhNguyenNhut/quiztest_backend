import { Injectable } from '@nestjs/common';

/** Must follow the same rules as the frontend `answerCheck.ts`. */
@Injectable()
export class GradingService {
  gradeQuestion(question: any, answer: any): { earned: number; possible: number } {
    const possible = question.points ?? 1;
    const earned = Math.round(possible * this.ratio(question, answer) * 100) / 100;
    return { earned, possible };
  }

  /** 0..1 share of the points. */
  private ratio(question: any, answer: any): number {
    if (!answer || answer.type !== question.type) return 0;
    const options: any[] = question.options ?? [];

    switch (question.type) {
      case 'single_choice': {
        const correct = options.find((o) => o.isCorrect);
        return correct && answer.optionId === correct.id ? 1 : 0;
      }
      case 'multiple_choice': {
        const correct = new Set(options.filter((o) => o.isCorrect).map((o) => o.id));
        const selected = new Set<string>(answer.optionIds ?? []);
        if (correct.size === 0 || correct.size !== selected.size) return 0;
        return [...correct].every((id) => selected.has(id)) ? 1 : 0;
      }
      case 'true_false': {
        const correct = options.find((o) => o.isCorrect);
        if (!correct || typeof answer.value !== 'boolean') return 0;
        return answer.value === (String(correct.text).toLowerCase() === 'true') ? 1 : 0;
      }
      case 'fill_in_blank': {
        const blanks: any[] = question.blanks ?? [];
        if (blanks.length === 0) return 0;
        const normalize = (value: unknown) => {
          const text = String(value ?? '').trim();
          return question.caseSensitive ? text : text.toLowerCase();
        };
        const count = blanks.filter((blank) => {
          const expected = normalize(blank.correctAnswer);
          return expected === '' || normalize(answer.values?.[blank.id]) === expected;
        }).length;
        return count / blanks.length;
      }
      case 'matching': {
        const pairs: any[] = question.matchingPairs ?? [];
        if (pairs.length === 0) return 0;
        return pairs.filter((p) => answer.pairs?.[p.id] === p.right).length / pairs.length;
      }
      case 'reading_comprehension': {
        // essay / short_answer children are not auto-graded
        const children: any[] = (question.childQuestions ?? []).filter(
          (c: any) => c.type !== 'essay' && c.type !== 'short_answer',
        );
        if (children.length === 0) return 0;
        const total = children.reduce(
          (sum, child) => sum + this.ratio(child, answer.childAnswers?.[child.id]),
          0,
        );
        return total / children.length;
      }
      default:
        return 0; // essay, short_answer: graded manually
    }
  }
}
