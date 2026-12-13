import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  arrangeBySection,
  ChecklistAnswerList,
  ChecklistQuestionList,
} from './ChecklistLayout';

const questions = [
  { uuid: 'title', description: 'Application', question_type: 'title' },
  { uuid: 'note', description: 'Note', question_type: 'text_area' },
  { uuid: 'team', description: 'Team', question_type: 'section' },
  {
    uuid: 'intro',
    description: 'Name the people involved.',
    question_type: 'instructions',
    section: 'team',
  },
  {
    uuid: 'budget',
    description: 'Budget',
    question_type: 'number',
  },
  {
    uuid: 'lead',
    description: 'Lead',
    question_type: 'text_input',
    section: 'team',
  },
  {
    uuid: 'orphan',
    description: 'Orphan',
    question_type: 'text_input',
    section: 'hidden-section',
  },
];

describe('arrangeBySection', () => {
  it('puts the questions of a section under it, in form order', () => {
    expect(
      arrangeBySection(questions).map(({ question, members }) => [
        question.uuid,
        members.map((member) => member.uuid),
      ]),
    ).toEqual([
      ['title', []],
      ['note', []],
      ['team', ['intro', 'lead']],
      ['budget', []],
      ['orphan', []],
    ]);
  });
});

describe('ChecklistQuestionList', () => {
  it('draws layout elements itself and answerable questions by callback', () => {
    render(
      <ChecklistQuestionList
        questions={questions}
        renderQuestion={(question) => (
          <label data-testid="field">{question.description}</label>
        )}
      />,
    );
    expect(screen.getByTestId('checklist-title')).toHaveTextContent(
      'Application',
    );
    expect(screen.getByTestId('checklist-section')).toHaveTextContent('Team');
    expect(screen.getByTestId('checklist-instructions')).toHaveTextContent(
      'Name the people involved.',
    );
    expect(
      screen.getAllByTestId('field').map((field) => field.textContent),
    ).toEqual(['Note', 'Lead', 'Budget', 'Orphan']);
    const section = within(screen.getByRole('region', { name: 'Team' }));
    expect(section.getByText('Lead')).toBeInTheDocument();
    expect(section.queryByText('Budget')).not.toBeInTheDocument();
  });

  it('leaves out a section with nothing to show under its heading', () => {
    const section = {
      uuid: 's',
      description: 'Team',
      question_type: 'section',
    };
    const renderList = (list: typeof questions) =>
      render(
        <ChecklistQuestionList questions={list} renderQuestion={() => null} />,
      );
    const { unmount } = renderList([section]);
    expect(screen.queryByTestId('checklist-section')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Team' })).toBeNull();
    unmount();

    const withHelp = { ...section, user_guidance: 'Nobody to name yet.' };
    renderList([withHelp]);
    expect(screen.getByText('Nobody to name yet.')).toBeInTheDocument();
  });

  it('keeps a section that holds only instructions', () => {
    render(
      <ChecklistQuestionList
        questions={questions.filter((q) => ['team', 'intro'].includes(q.uuid))}
        renderQuestion={() => null}
      />,
    );
    expect(screen.getByRole('region', { name: 'Team' })).toHaveTextContent(
      'Name the people involved.',
    );
  });
});

describe('ChecklistAnswerList', () => {
  const renderList = () =>
    render(
      <ChecklistAnswerList
        questions={questions}
        renderAnswer={(question) => `answer to ${question.description}`}
      />,
    );

  it('shows the answers under the title and section headings', () => {
    renderList();
    expect(screen.getByTestId('checklist-title')).toHaveTextContent(
      'Application',
    );
    const team = screen.getByRole('region', { name: 'Team' });
    expect(within(team).getByText('answer to Lead')).toBeInTheDocument();
    expect(within(team).queryByText('answer to Budget')).toBeNull();
    expect(screen.getByText('answer to Budget')).toBeInTheDocument();
    expect(screen.getByText('answer to Orphan')).toBeInTheDocument();
  });

  it('leaves out instructions and gives headings no answer', () => {
    renderList();
    expect(screen.queryByText('Name the people involved.')).toBeNull();
    expect(screen.queryByText('answer to Application')).toBeNull();
    expect(screen.queryByText('answer to Team')).toBeNull();
  });

  it('heads the answers inside a section with its titles', () => {
    const inTeam = (
      uuid: string,
      description: string,
      question_type: string,
    ) => ({
      uuid,
      description,
      question_type,
      section: 'team',
    });
    render(
      <ChecklistAnswerList
        questions={[
          { uuid: 'team', description: 'Team', question_type: 'section' },
          inTeam('t1', 'Lead', 'title'),
          inTeam('n1', 'Name', 'text_input'),
          inTeam('t2', 'Deputy', 'title'),
          inTeam('n2', 'Name', 'text_input'),
        ]}
        renderAnswer={(question) => `answer ${question.uuid}`}
      />,
    );
    const team = screen.getByRole('region', { name: 'Team' });
    const order = ['Lead', 'answer n1', 'Deputy', 'answer n2'].map((text) =>
      team.textContent.indexOf(text),
    );
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('leaves out a title with no answers under it', () => {
    render(
      <ChecklistAnswerList
        questions={[
          {
            uuid: 't1',
            description: 'Read this first',
            question_type: 'title',
          },
          { uuid: 'i', description: 'Text', question_type: 'instructions' },
          { uuid: 't2', description: 'About the team', question_type: 'title' },
          { uuid: 'team', description: 'Team', question_type: 'section' },
          {
            uuid: 'lead',
            description: 'Lead',
            question_type: 'text_input',
            section: 'team',
          },
          { uuid: 't3', description: 'Thank you', question_type: 'title' },
        ]}
        renderAnswer={(question) => `answer to ${question.description}`}
      />,
    );
    // The middle one heads the section after it.
    expect(
      screen.getAllByTestId('checklist-title').map((el) => el.textContent),
    ).toEqual(['About the team']);
  });
});
