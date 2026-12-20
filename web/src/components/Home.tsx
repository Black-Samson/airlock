import { ChamberDemo } from './ChamberDemo'
import { ConnectButtons } from './ConnectButtons'
import { HomeSections } from './HomeSections'

export function Home(props: Parameters<typeof ConnectButtons>[0]) {
  return (
    <>
      <div className="split home">
        <section>
          <h1>
            <span>Instant for normal payments.</span> <span>A safety pause only when something looks wrong.</span>
          </h1>
          <p className="lead">
            Trusted contacts are paid at once. A new address waits in the airlock until the receiver confirms or the time
            is up. Until then, you can take the money back.
          </p>
          <ConnectButtons {...props} />
        </section>
        <ChamberDemo />
      </div>
      <HomeSections busy={props.busy} onPractice={props.onPractice} />
    </>
  )
}
