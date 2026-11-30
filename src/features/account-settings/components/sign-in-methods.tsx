import type { AccountProfile } from '@/schemas/account'
import { SignInProviderRow } from './sign-in-provider-row'

export function SignInMethods({ profile }: { profile: AccountProfile }) {
  return (
    <section aria-labelledby="sign-in-methods-heading" className="flex flex-col gap-3">
      <h2
        id="sign-in-methods-heading"
        className="text-[15px] font-semibold leading-5 text-foreground md:text-[16px] md:leading-[21px] lg:text-[17px] lg:leading-[22px]"
      >
        Sign-in methods
      </h2>
      <SignInProviderRow profile={profile} />
    </section>
  )
}
