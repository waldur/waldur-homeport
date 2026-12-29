# waldur-marketplace

What ordering a resource needs, shared by the portal (`src/`) and the
micro-apps (`apps/*`): the deploy form, and a proposal's resource request.

## What is here

| Module                     | What it holds                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------- |
| `options/optionVisibility` | `visible_if` rules: which options are hidden, and the values left once they are         |
| `options/optionRequired`   | Which options must be given a value                                                     |
| `options/requiredOptions`  | Required options that have no value yet, by label                                       |
| `options/optionPattern`    | The pattern a text option must match                                                    |
| `options/optionTransform`  | Case, prefix and suffix added to a text option's value                                  |
| `options/optionGroups`     | The step of the order form an option belongs to                                         |
| `options/optionErrors`     | The backend's errors, sorted by option; which types may be unique                       |
| `options/derivedLimits`    | Limits worked out from options (`component_formula`, `component_sum`) and their bounds  |
| `options/modelSelection`   | The option that holds a resource's models, and All models                               |
| `options/secretOptions`    | A secret option's policy and the check of a value                                       |
| `plan/prices`              | What a plan costs: per component, per period, and an order's totals                     |
| `plan/effectiveComponents` | An offering's components as a plan bills them                                           |
| `plan/limitUnits`          | Offerings whose limits are stored in MB and shown in GB; which components customers see |
| `plan/offeringLimits`      | The least and most a customer may ask for, and the check of a value                     |
| `plan/amounts`             | Reading and checking a typed amount                                                     |
| `plan/billingPeriods`      | The periods a price is shown for, and how many plan units each spans                    |
| `plan/prepaidTotalDisplay` | Prepaid components shown as one total; the months a subscription runs                   |
| `plan/discountFormula`     | Volume discount tiers, to and from the formula stored                                   |
| `plan/componentQuantity`   | An amount of a component as text                                                        |

Except for `options/optionErrors`, the option rules mirror rules the backend checks as
well: change both together. In waldur-mastermind, under `src/waldur_mastermind`:

- `marketplace/option_registry`: visibility, required options, unique values
- `common/serializers.py`: patterns, prefix, suffix and case
- `common/enums.py`: groups
- `common/secrets.py`: secrets
- `marketplace/catalog/options/derived_limits.py`: derived limits
- `marketplace/model_lists.py`: model selection

## Rules

- **No router, no store, no `@/` imports.** What an app knows comes in as
  props or arguments.
- **No provider plugins.** Fields only one provider's offerings use
  (Kubernetes, IPsec, OpenStack pickers) stay in the portal.
- **Amounts have no currency.** Prices come out as numbers; whoever shows them
  adds the deployment's currency (`formatAmount` in `waldur-i18n-runtime`).
- **The SDK is not a dependency here.** `waldur-js-client` resolves through
  workspace hoisting, as in `waldur-proposals`.

To move more here, follow "Moving code here" in `packages/proposals/README.md`.
