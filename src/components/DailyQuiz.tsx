import { CheckCircle2, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import type { QuizQuestion } from '../../shared/types.ts';

interface DailyQuizProps {
  dayNumber: number;
  questions: QuizQuestion[];
  answers: Record<string, number>;
  submitted: boolean;
  onSelectAnswer: (questionId: string, optionIndex: number) => void;
  onSubmitQuiz: () => void;
  onResetQuiz: () => void;
}

export function DailyQuiz({
  dayNumber,
  questions,
  answers,
  submitted,
  onSelectAnswer,
  onSubmitQuiz,
  onResetQuiz,
}: DailyQuizProps) {
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const correctCount = questions.filter((q) => answers[q.id] === q.correctIndex).length;
  const allAnswered = questions.length > 0 && answeredCount === questions.length;

  return (
    <div className="quiz-card">
      <div className="quiz-header">
        <div>
          <span className="pill pill-evening">
            <Sparkles size={13} />
            Nightly Retention Quiz · Day {dayNumber}
          </span>
          <h3>Test Tonight’s Recall</h3>
          <p className="muted-sm">
            {questions.length} quick question{questions.length === 1 ? '' : 's'} generated from today’s material.
          </p>
        </div>

        {submitted && (
          <div className="quiz-score-badge">
            <span className="score-num">
              {correctCount}/{questions.length}
            </span>
            <span className="score-label">
              {correctCount === questions.length
                ? 'Mastered!'
                : correctCount >= Math.ceil(questions.length * 0.7)
                  ? 'Solid Recall'
                  : 'Review Takeaways'}
            </span>
          </div>
        )}
      </div>

      <div className="quiz-questions">
        {questions.map((q, qIdx) => {
          const selected = answers[q.id];
          const isCorrect = selected === q.correctIndex;

          return (
            <div key={q.id} className="quiz-question-block">
              <div className="quiz-prompt">
                <span className="q-index">Q{qIdx + 1}</span>
                <span>{q.prompt}</span>
              </div>

              <div className="quiz-options">
                {q.options.map((opt, optIdx) => {
                  const isPicked = selected === optIdx;
                  const isRightOption = q.correctIndex === optIdx;

                  let stateClass = '';
                  if (submitted) {
                    if (isRightOption) stateClass = 'opt-correct';
                    else if (isPicked && !isRightOption) stateClass = 'opt-wrong';
                  } else if (isPicked) {
                    stateClass = 'opt-selected';
                  }

                  return (
                    <button
                      key={`${q.id}-${optIdx}`}
                      type="button"
                      disabled={submitted}
                      onClick={() => onSelectAnswer(q.id, optIdx)}
                      className={`quiz-option ${stateClass}`}
                    >
                      <span className="opt-letter">{String.fromCharCode(65 + optIdx)}</span>
                      <span className="opt-text">{opt}</span>
                      {submitted && isRightOption && <CheckCircle2 size={16} className="opt-icon-ok" />}
                      {submitted && isPicked && !isRightOption && (
                        <XCircle size={16} className="opt-icon-bad" />
                      )}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <div className={`quiz-explanation ${isCorrect ? 'exp-ok' : 'exp-review'}`}>
                  <strong>{isCorrect ? 'Correct:' : 'Review:'}</strong> {q.explanation}
                  <span className="exp-ref">Source: {q.sourceRef}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="quiz-footer">
        {!submitted ? (
          <button
            type="button"
            className="btn-primary"
            disabled={!allAnswered}
            onClick={onSubmitQuiz}
          >
            {allAnswered
              ? 'Check Tonight’s Answers'
              : `Answer all questions (${answeredCount}/${questions.length})`}
          </button>
        ) : (
          <button type="button" className="btn-secondary" onClick={onResetQuiz}>
            <RotateCcw size={15} />
            Retake Quiz
          </button>
        )}
      </div>
    </div>
  );
}
