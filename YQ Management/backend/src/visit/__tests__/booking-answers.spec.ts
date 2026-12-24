import { bookingAnswers, questionLabels } from '../booking-answers';

describe('bookingAnswers', () => {
  const labels = questionLabels(
    [{ id: 'q_1798140085841_0', label: 'Any allergies?' }],
    { customFields: [{ id: 'k3j2h5x9a', label: 'Date of birth' }] },
    null,
  );

  it('shows each answer once, under the question as it was asked', () => {
    expect(
      bookingAnswers(
        {
          q_1798140085841_0: 'Penicillin',
          k3j2h5x9a: '1990-02-01',
          'Date of birth': '1990-02-01',
          date_of_birth: '1990-02-01',
          dob: '1990-02-01',
          dateOfBirth: '1990-02-01',
        },
        labels,
      ),
    ).toEqual([
      { question: 'Any allergies?', answer: 'Penicillin' },
      { question: 'Date of birth', answer: '1990-02-01' },
    ]);
  });

  it('never shows an id in place of a question', () => {
    expect(
      bookingAnswers(
        {
          q_17_3: 'Google',
          a8f2k1m9z: 'Red',
          'Which colour?': 'Red',
          which_colour_: 'Red',
        },
        {},
      ),
    ).toEqual([
      { question: 'Which colour?', answer: 'Red' },
      { question: 'A question you have since removed', answer: 'Google' },
    ]);
  });

  it('reads ticks, lists and named fields, and skips what was left empty', () => {
    expect(
      bookingAnswers(
        { a: true, b: ['Wash', 'Cut'], c: '', d: null, tableSize: 4 },
        { a: 'I agree', b: 'What would you like?', c: 'Notes', d: 'More' },
      ),
    ).toEqual([
      { question: 'I agree', answer: 'Yes' },
      { question: 'What would you like?', answer: 'Wash, Cut' },
      { question: 'Table size', answer: '4' },
    ]);
    expect(bookingAnswers('ENC:abc', {})).toEqual([]);
    expect(bookingAnswers(null, {})).toEqual([]);
  });
});
