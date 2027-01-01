# waldur-marketplace

What ordering a resource needs, shared by the portal (`src/`) and the
micro-apps (`apps/*`): the deploy form, a proposal's resource request, and
approving an order.

## What is here

| Module                     | What it holds                                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `orders/useOrderRequest`   | A request waiting for approval: who may approve, decline or withdraw it, and doing so (`OrderRequestButtons` draws it) |
| `orders/orderMutations`    | Approving and declining an order for the organization that asked                                                       |
| `options/optionVisibility` | `visible_if` rules: which options are hidden, and the values left once they are                                        |
| `options/optionRequired`   | Which options must be given a value                                                                                    |
| `options/requiredOptions`  | Required options that have no value yet, by label                                                                      |
| `options/optionPattern`    | The pattern a text option must match                                                                                   |
| `options/optionTransform`  | Case, prefix and suffix added to a text option's value                                                                 |
| `options/optionGroups`     | The step of the order form an option belongs to                                                                        |
| `options/optionErrors`     | The backend's errors, sorted by option; which types may be unique                                                      |
| `options/derivedLimits`    | Limits worked out from options (`component_formula`, `component_sum`) and their bounds                                 |
| `options/modelSelection`   | The option that holds a resource's models, and All models                                                              |
| `options/secretOptions`    | A secret option's policy and the check of a value                                                                      |
| `options/cidrOptions`      | A network option's policy, its description and the check of a value                                                    |
| `options/ipNetworks`       | IPv4 and IPv6 networks: parsing, overlaps                                                                              |
| `options/cidrSyntax`       | Whether a text is an IPv4 or IPv6 network                                                                              |
| `options/k8sEgressRules`   | A cluster's outbound rules: their check and their text                                                                 |
| `options/ipsecVpn`         | An IPsec tunnel: the provider's policy, the check of a value and its text                                              |
| `options/optionSummary`    | The options an order or request answers, as labels and text                                                            |
| `options/flattenErrors`    | Nested errors as lines                                                                                                 |
| `options/optionValidators` | The check of an option's value, with Required and the rules comparing two options                                      |
| `options/fieldComparison`  | Greater or less than another option                                                                                    |
| `options/components`       | `OptionsForm`: the inputs of an offering's options, and the fields of the types no provider owns                       |
| `plan/prices`              | What a plan costs: per component, per period, and an order's totals                                                    |
| `plan/effectiveComponents` | An offering's components as a plan bills them                                                                          |
| `plan/limitUnits`          | Offerings whose limits are stored in MB and shown in GB; which components customers see                                |
| `plan/offeringLimits`      | The least and most a customer may ask for, and the check of a value                                                    |
| `plan/amounts`             | Reading and checking a typed amount                                                                                    |
| `plan/billingPeriods`      | The periods a price is shown for, and how many plan units each spans                                                   |
| `plan/prepaidTotalDisplay` | Prepaid components shown as one total; the months a subscription runs                                                  |
| `plan/discountFormula`     | Volume discount tiers, to and from the formula stored                                                                  |
| `plan/orderStartDate`      | When an order may start: its bounds, and whether it is required (`OrderStartDateRow` asks)                             |
| `plan/componentQuantity`   | An amount of a component as text                                                                                       |
| `plan/orderPrices`         | The prices of the plan and limits an order form holds                                                                  |
| `plan/prepaidCost`         | What a prepaid component costs, and how that is worked out                                                             |
| `plan/prepaidConstraints`  | The subscription lengths a prepaid offering allows                                                                     |
| `plan/prepaidDurationMode` | Asking for a length in months where no start date is known, as in a proposal                                           |
| `plan/readOnlyComponents`  | Components whose amount is decided outside the order form                                                              |
| `plan/billingMode`         | How a plan bills, and what that is called                                                                              |
| `plan/components`          | The plan's amounts and prices as an order form shows them: `TabbedPlanComponents`                                      |

Except for `options/optionErrors`, the option rules mirror rules the backend checks as
well: change both together. In waldur-mastermind, under `src/waldur_mastermind`:

- `marketplace/option_registry`: visibility, required options, unique values
- `common/serializers.py`: patterns, prefix, suffix and case
- `common/enums.py`: groups
- `common/secrets.py`: secrets
- `marketplace/catalog/options/derived_limits.py`: derived limits
- `marketplace/model_lists.py`: model selection
- `common/cidr.py`: networks

## Rules

- **No router, no store, no `@/` imports.** What an app knows comes in as
  props or arguments.
- **No provider plugins.** Option fields only one provider's offerings use
  (Kubernetes, IPsec, OpenStack pickers) stay in the portal.
- **`OptionsForm` is told the rest.** `fields` maps an option type to its field,
  and `omittedTypes` lists the types a form does not ask for. An option of any
  other type is a line of text. `getUnsupportedOptions` names those options, so
  that an app can link to the portal in place of the form. The portal's fields
  are in `src/marketplace/common/providerOptionFields.tsx`.
- **The currency is given.** Calculated prices come out as numbers, and
  `TabbedPlanComponents` takes the deployment's currency as a prop. So does
  what else a deployment decides: whether prices exclude VAT, whether they are
  hidden, and the row asking for a start date. The portal's
  `src/marketplace/details/plan/TabbedPlanComponents.tsx` fills these in.
- **The SDK is not a dependency here.** `waldur-js-client` resolves through
  workspace hoisting, as in `waldur-proposals`.

To move more here, follow "Moving code here" in `packages/proposals/README.md`.
