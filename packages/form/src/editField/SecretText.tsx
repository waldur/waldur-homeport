import { EyeIcon, EyeSlashIcon } from '@phosphor-icons/react';
import { Component } from 'react';

/** A secret shown masked, with an eye button to reveal it. */
export class SecretText extends Component<
  { value: string },
  { showSecret: boolean }
> {
  state = {
    showSecret: false,
  };

  render() {
    return (
      <>
        <button
          className="bg-transparent border-0 p-0 m-0 cursor-pointer text-quaternary hover:text-secondary inline-flex items-center"
          type="button"
          onClick={this.toggle}
        >
          {this.state.showSecret ? (
            <EyeSlashIcon size={20} weight="bold" />
          ) : (
            <EyeIcon size={20} weight="bold" />
          )}
        </button>{' '}
        {/* Blacked out in feedback screenshots, shown or not. */}
        <span className="wrap-anywhere" data-feedback-mask="">
          {this.getValue()}
        </span>
      </>
    );
  }

  toggle = () => {
    this.setState((state) => ({
      showSecret: !state.showSecret,
    }));
  };

  getValue = () =>
    this.state.showSecret
      ? this.props.value
      : this.props.value
        ? '••••••••••••'
        : '';
}
