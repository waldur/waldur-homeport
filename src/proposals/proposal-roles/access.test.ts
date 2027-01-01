import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import { setRoleNameSource } from 'waldur-proposals';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';

import {
  changesAnyHolder,
  evaluatorAccess,
  moveLeadRefusal,
  revokeHolderRefusal,
} from './access';

const proposal = {
  uuid: 'proposal-uuid',
  state: 'in_review',
  call_uuid: 'call-uuid',
  call_managing_organisation_uuid: 'org-uuid',
  created_by_uuid: 'author-uuid',
} as any;

const onCall = (role_name: string) => ({
  role_name,
  scope_type: 'call',
  scope_uuid: 'call-uuid',
});

const onProposal = (role_name: string) => ({
  role_name,
  scope_type: 'proposal',
  scope_uuid: 'proposal-uuid',
});

const user = (uuid: string, permissions: any[] = []) =>
  ({ uuid, is_staff: false, permissions }) as any;

const manager = user('manager-uuid', [onCall('CALL.MANAGER')]);
const panelMember = user('panel-uuid', [onCall('CALL.PANEL_MEMBER')]);

const assignmentStep = {
  kind: 'assignment',
  completer: 'panel_member',
  is_completer: true,
} as any;

const reportStep = {
  kind: 'assessment',
  completer: 'proposal_role',
  is_completer: true,
} as any;

const access = (
  viewer: any,
  activeStep: any = undefined,
  heldRoles: any[] = [],
) => evaluatorAccess({ user: viewer, proposal, activeStep, heldRoles });

describe('evaluatorAccess', () => {
  beforeEach(() => {
    vi.spyOn(ENV, 'roles', 'get').mockReturnValue([
      {
        name: 'CALL.MANAGER',
        permissions: [PermissionEnum.UPDATE_CALL],
      },
      { name: 'CALL.PANEL_MEMBER', permissions: [] },
      { name: 'PROPOSAL.MEMBER', permissions: [] },
    ] as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('on a step the panel chair completes', () => {
    const chairStep = { ...assignmentStep, completer: 'panel_chair' };
    const nothing = {
      canManageEvaluators: false,
      canViewEvaluators: false,
      completesActiveStep: false,
    };

    it.each([
      ["the call's chair or vice-chair", panelMember],
      [
        "a round's chair or vice-chair, who holds no role on the call",
        user('round-chair-uuid', [
          {
            role_name: 'ROUND.PANEL_MEMBER',
            scope_type: 'round',
            scope_uuid: 'round-uuid',
          },
        ]),
      ],
    ])('lets %s assign evaluators and complete it', (_name, chair) => {
      expect(access(chair, chairStep)).toEqual({
        canManageEvaluators: true,
        canViewEvaluators: true,
        completesActiveStep: true,
      });
    });

    it("gives another panel member and another round's chair nothing", () => {
      expect(
        access(panelMember, { ...chairStep, is_completer: false }),
      ).toEqual(nothing);
    });

    it('gives a chair on the applicant team nothing', () => {
      const applicant = user('chair-uuid', [
        onCall('CALL.PANEL_MEMBER'),
        onProposal('PROPOSAL.MEMBER'),
      ]);
      expect(access(applicant, chairStep)).toEqual(nothing);
    });
  });

  it.each(['applicant', 'call_manager', 'offering_manager'])(
    'offers no step card to a completer acting elsewhere: %s',
    (completer) => {
      expect(
        access(panelMember, { ...reportStep, completer }).completesActiveStep,
      ).toBe(false);
    },
  );

  it('lets those overseeing the call manage and see evaluators', () => {
    expect(access(manager)).toMatchObject({
      canManageEvaluators: true,
      canViewEvaluators: true,
    });
  });

  it('keeps a call manager who wrote the proposal away from its evaluators', () => {
    const author = user('author-uuid', [onCall('CALL.MANAGER')]);
    expect(access(author, assignmentStep)).toEqual({
      canManageEvaluators: false,
      canViewEvaluators: false,
      completesActiveStep: false,
    });
  });

  it('keeps every member of the applicant team away, not only the author', () => {
    const member = user('member-uuid', [
      onCall('CALL.MANAGER'),
      onProposal('PROPOSAL.MEMBER'),
    ]);
    expect(access(member, reportStep, [{ role_uuid: 'rapporteur' }])).toEqual({
      canManageEvaluators: false,
      canViewEvaluators: false,
      completesActiveStep: false,
    });
  });

  it('shows staff the evaluators of a proposal they are on the team of', () => {
    const staffAuthor = { ...user('author-uuid'), is_staff: true };
    const staffMember = {
      ...user('member-uuid', [onProposal('PROPOSAL.MEMBER')]),
      is_staff: true,
    };
    for (const viewer of [staffAuthor, staffMember]) {
      for (const step of [undefined, assignmentStep, reportStep]) {
        expect(access(viewer, step)).toEqual({
          canManageEvaluators: true,
          canViewEvaluators: true,
          completesActiveStep: false,
        });
      }
    }
  });

  it('lets the completer of a running assignment step manage evaluators and complete it', () => {
    expect(access(panelMember, assignmentStep)).toEqual({
      canManageEvaluators: true,
      canViewEvaluators: true,
      completesActiveStep: true,
    });
    // Outside the assignment step a panel member picks nobody.
    expect(
      access(panelMember, { ...assignmentStep, kind: 'assessment' }),
    ).toMatchObject({ canManageEvaluators: false, canViewEvaluators: false });
  });

  it('lets a holder see evaluators and complete the step their role completes', () => {
    const holder = user('holder-uuid');
    expect(access(holder, reportStep, [{ role_uuid: 'rapporteur' }])).toEqual({
      canManageEvaluators: false,
      canViewEvaluators: true,
      completesActiveStep: true,
    });
    expect(
      access(holder, { ...reportStep, is_completer: false }, [
        { role_uuid: 'other' },
      ]),
    ).toEqual({
      canManageEvaluators: false,
      canViewEvaluators: true,
      completesActiveStep: false,
    });
  });

  it('gives a bystander nothing', () => {
    expect(
      access(user('someone'), { ...assignmentStep, is_completer: false }),
    ).toEqual({
      canManageEvaluators: false,
      canViewEvaluators: false,
      completesActiveStep: false,
    });
  });
});

describe('changesAnyHolder', () => {
  beforeEach(() => {
    vi.spyOn(ENV, 'roles', 'get').mockReturnValue([
      { name: 'CALL.MANAGER', permissions: [PermissionEnum.UPDATE_CALL] },
      { name: 'CALL.PANEL_MEMBER', permissions: [] },
    ] as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is for staff and those overseeing the call, not a peer', () => {
    expect(changesAnyHolder({ ...panelMember, is_staff: true }, proposal)).toBe(
      true,
    );
    expect(changesAnyHolder(manager, proposal)).toBe(true);
    expect(changesAnyHolder(panelMember, proposal)).toBe(false);
    expect(changesAnyHolder(undefined, proposal)).toBe(false);
  });

  it('is not for a call manager on the applicant team', () => {
    const author = user('author-uuid', [onCall('CALL.MANAGER')]);
    expect(changesAnyHolder(author, proposal)).toBe(false);
  });
});

describe('peer rules on holders', () => {
  const alice = { uuid: 'a', user_uuid: 'alice', is_lead: true };
  const bob = { uuid: 'b', user_uuid: 'bob', is_lead: false };

  it('lets a peer make someone the lead only of a role without one', () => {
    expect(
      moveLeadRefusal({
        changesAny: false,
        userUuid: 'bob',
        holders: [{ ...alice, is_lead: false }, bob],
        to: bob,
      }),
    ).toBeUndefined();
    expect(
      moveLeadRefusal({
        changesAny: false,
        userUuid: 'bob',
        holders: [alice, bob],
        to: bob,
      }),
    ).toMatch(/only its lead hands it over/);
  });

  it('lets the lead hand the lead over', () => {
    expect(
      moveLeadRefusal({
        changesAny: false,
        userUuid: 'alice',
        holders: [alice, bob],
        to: bob,
      }),
    ).toBeUndefined();
  });

  it('lets those overseeing the call move any lead', () => {
    expect(
      moveLeadRefusal({
        changesAny: true,
        userUuid: 'manager',
        holders: [alice, bob],
        to: bob,
      }),
    ).toBeUndefined();
  });

  it('names the call manager as staff renamed the role', () => {
    setRoleNameSource(() => 'Programme officer');
    onTestFinished(() => setRoleNameSource(() => undefined));
    const refused = { changesAny: false, userUuid: 'bob' };
    expect(
      moveLeadRefusal({ ...refused, holders: [alice, bob], to: bob }),
    ).toMatch(/or the Programme officer moves it\.$/);
    expect(revokeHolderRefusal({ ...refused, holder: alice })).toBe(
      'Only the Programme officer takes a role away from someone else.',
    );
  });

  it('lets a peer revoke only their own role', () => {
    expect(
      revokeHolderRefusal({ changesAny: false, userUuid: 'bob', holder: bob }),
    ).toBeUndefined();
    expect(
      revokeHolderRefusal({
        changesAny: false,
        userUuid: 'bob',
        holder: alice,
      }),
    ).toMatch(/Only the call manager/);
    expect(
      revokeHolderRefusal({ changesAny: true, userUuid: 'bob', holder: alice }),
    ).toBeUndefined();
  });
});
