import checkNeedsAccessibleName from './rules/check-needs-accessible-name.js';
import dynamicTabParams from './rules/dynamic-tab-params.js';
import enforceActionsDropdownInTables from './rules/enforce-actions-dropdown-in-tables.js';
import enforceBadgeIconPatterns from './rules/enforce-badge-icon-patterns.js';
import enforceBadgePropsConsistency from './rules/enforce-badge-props-consistency.js';
import enforceBadgeRightIconPattern from './rules/enforce-badge-right-icon-pattern.js';
import enforceBorderRadiusTokens from './rules/enforce-border-radius-tokens.js';
import enforceDialogButtonOrder from './rules/enforce-dialog-button-order.js';
import enforceDisabledButtonTooltip from './rules/enforce-disabled-button-tooltip.js';
import enforceFeaturedIcon from './rules/enforce-featured-icon.js';
import enforceNoResultWithCta from './rules/enforce-noresult-with-cta.js';
import enforcePhosphorIconWeight from './rules/enforce-phosphor-icon-weight.js';
import enforceRenderFieldOrDash from './rules/enforce-render-field-or-dash.js';
import iconButtonNeedsAccessibleName from './rules/icon-button-needs-accessible-name.js';
import noArbitraryBorderWidth from './rules/no-arbitrary-border-width.js';
import noArbitraryLeading from './rules/no-arbitrary-leading.js';
import noBrowserLocaleDate from './rules/no-browser-locale-date.js';
import noCloseIconInAlertActions from './rules/no-close-icon-in-alert-actions.js';
import noDirectClientUsage from './rules/no-direct-client-usage.js';
import noDirectFieldAdapter from './rules/no-direct-field-adapter.js';
import noDisplayDateTokens from './rules/no-display-date-tokens.js';
import noEditButtonSizeOverride from './rules/no-edit-button-size-override.js';
import noHandRolledModalFooter from './rules/no-hand-rolled-modal-footer.js';
import noHandRolledTable from './rules/no-hand-rolled-table.js';
import noInteractiveInTabTrigger from './rules/no-interactive-in-tab-trigger.js';
import noLiteralColor from './rules/no-literal-color.js';
import noLonePropertyItemInList from './rules/no-lone-property-item-in-list.js';
import noManualIconColorsInBadges from './rules/no-manual-icon-colors-in-badges.js';
import noNativeDateInput from './rules/no-native-date-input.js';
import noOrphanFormLabel from './rules/no-orphan-form-label.js';
import noRawCodeElement from './rules/no-raw-code-element.js';
import noRawStatusRamp from './rules/no-raw-status-ramp.js';
import noRedundantViMock from './rules/no-redundant-vi-mock.js';
import noRemLength from './rules/no-rem-length.js';
import noSharedComponentCopy from './rules/no-shared-component-copy.js';
import noStaticInlineStyle from './rules/no-static-inline-style.js';
import noSuccessButton from './rules/no-success-button.js';
import noTemplateInTranslate from './rules/no-template-in-translate.js';
import noTooltipOnBareIcon from './rules/no-tooltip-on-bare-icon.js';
import noUndefinedInMutationBody from './rules/no-undefined-in-mutation-body.js';
import noUnknownClass from './rules/no-unknown-class.js';
import preferClassnamesUtility from './rules/prefer-classnames-utility.js';
import preferMutateOverMutateAsync from './rules/prefer-mutate-over-mutateAsync.js';
import preferTokenUtility from './rules/prefer-token-utility.js';
import preferTypedProperty from './rules/prefer-typed-property.js';
import propertyItemInList from './rules/property-item-in-list.js';
import requireBorderColor from './rules/require-border-color.js';
import requireDarkPair from './rules/require-dark-pair.js';
import requireFontSizeScale from './rules/require-font-size-scale.js';
import requireWeightScale from './rules/require-weight-scale.js';
import tableCellOneLine from './rules/table-cell-one-line.js';

export default {
  rules: {
    'enforce-actions-dropdown-in-tables': enforceActionsDropdownInTables,
    'enforce-badge-icon-patterns': enforceBadgeIconPatterns,
    'enforce-badge-props-consistency': enforceBadgePropsConsistency,
    'no-literal-color': noLiteralColor,
    'no-rem-length': noRemLength,
    'no-shared-component-copy': noSharedComponentCopy,
    'no-static-inline-style': noStaticInlineStyle,
    'no-lone-property-item-in-list': noLonePropertyItemInList,
    'no-close-icon-in-alert-actions': noCloseIconInAlertActions,
    'no-success-button': noSuccessButton,
    'no-manual-icon-colors-in-badges': noManualIconColorsInBadges,
    'enforce-badge-right-icon-pattern': enforceBadgeRightIconPattern,
    'enforce-dialog-button-order': enforceDialogButtonOrder,
    'no-hand-rolled-table': noHandRolledTable,
    'table-cell-one-line': tableCellOneLine,
    'no-native-date-input': noNativeDateInput,
    'no-display-date-tokens': noDisplayDateTokens,
    'no-browser-locale-date': noBrowserLocaleDate,
    'no-raw-code-element': noRawCodeElement,
    'no-hand-rolled-modal-footer': noHandRolledModalFooter,
    'no-direct-client-usage': noDirectClientUsage,
    'no-edit-button-size-override': noEditButtonSizeOverride,
    'dynamic-tab-params': dynamicTabParams,
    'require-border-color': requireBorderColor,
    'no-arbitrary-border-width': noArbitraryBorderWidth,
    'no-arbitrary-leading': noArbitraryLeading,
    'no-raw-status-ramp': noRawStatusRamp,
    'prefer-token-utility': preferTokenUtility,
    'prefer-typed-property': preferTypedProperty,
    'property-item-in-list': propertyItemInList,
    'require-dark-pair': requireDarkPair,
    'require-font-size-scale': requireFontSizeScale,
    'require-weight-scale': requireWeightScale,
    'no-orphan-form-label': noOrphanFormLabel,
    'no-interactive-in-tab-trigger': noInteractiveInTabTrigger,
    'no-tooltip-on-bare-icon': noTooltipOnBareIcon,
    'check-needs-accessible-name': checkNeedsAccessibleName,
    'icon-button-needs-accessible-name': iconButtonNeedsAccessibleName,
    'enforce-phosphor-icon-weight': enforcePhosphorIconWeight,
    'prefer-classnames-utility': preferClassnamesUtility,
    'enforce-render-field-or-dash': enforceRenderFieldOrDash,
    'prefer-mutate-over-mutateAsync': preferMutateOverMutateAsync,
    'no-direct-field-adapter': noDirectFieldAdapter,
    'enforce-disabled-button-tooltip': enforceDisabledButtonTooltip,
    'no-template-in-translate': noTemplateInTranslate,
    'no-undefined-in-mutation-body': noUndefinedInMutationBody,
    'no-unknown-class': noUnknownClass,

    // Design system rules
    'enforce-featured-icon': enforceFeaturedIcon,
    'enforce-border-radius-tokens': enforceBorderRadiusTokens,
    'enforce-noresult-with-cta': enforceNoResultWithCta,
    'no-redundant-vi-mock': noRedundantViMock,
  },
};
