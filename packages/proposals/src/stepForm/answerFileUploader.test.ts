import { describe, expect, it, vi } from 'vitest';

import {
  answerFileUploadError,
  toAnswerFileUploader,
} from './answerFileUploader';

// As waldur-auth-core rejects with a refused request: the body, kept whole
// under `data` too, beside the status.
const refused = (status: number, body: Record<string, unknown>) => ({
  ...body,
  data: body,
  status,
});

describe('answerFileUploadError', () => {
  it("gives the backend's reason as it is when it names the file", () => {
    const message = 'Project plan: “plan.pdf” is 12.0 MB; the limit is 10 MB.';
    expect(
      answerFileUploadError(refused(400, { file: message }), 'plan.pdf'),
    ).toBe(message);
  });

  it('names the file in front of a reason that does not', () => {
    expect(
      answerFileUploadError(
        refused(400, { question_uuid: ['This question takes no files.'] }),
        'plan.pdf',
      ),
    ).toBe('“plan.pdf”: This question takes no files.');
  });

  it('says a body too large for the server is too large to send', () => {
    expect(
      answerFileUploadError(
        { body: '<html>413</html>', status: 413 },
        'plan.pdf',
      ),
    ).toBe('“plan.pdf” is too large to send.');
  });

  it('says a request that got no answer could not be sent', () => {
    expect(
      answerFileUploadError(new TypeError('Failed to fetch'), 'plan.pdf'),
    ).toBe(
      '“plan.pdf” could not be sent. Check your connection and try again.',
    );
  });
});

describe('toAnswerFileUploader', () => {
  it('sends the question and the file, and returns the stored entry', async () => {
    const entry = {
      name: 'plan.pdf',
      size: 8,
      mime_type: 'application/pdf',
      stored_file_id: 'f1',
      limit: 1,
      discarded: [],
    };
    const send = vi.fn().mockResolvedValue({ data: entry });
    const file = new File(['%PDF'], 'plan.pdf');

    await expect(toAnswerFileUploader(send)('q1', file)).resolves.toEqual(
      entry,
    );
    expect(send).toHaveBeenCalledWith({ question_uuid: 'q1', file });
  });

  it('rejects with the reason to show', async () => {
    const send = vi
      .fn()
      .mockRejectedValue(refused(400, { file: '“plan.pdf” is not a PDF.' }));

    await expect(
      toAnswerFileUploader(send)('q1', new File(['x'], 'plan.pdf')),
    ).rejects.toThrow('“plan.pdf” is not a PDF.');
  });
});
