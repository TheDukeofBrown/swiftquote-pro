/** An illustration of the quote builder on a phone. Example data only. */
export default function HeroMockup() {
  return (
    <div className="phonebox" aria-hidden="true">
      <div className="phone">
        <div className="screen">
          <div className="bar">
            New quote <small>Example</small>
          </div>
          <div className="body">
            <div className="cap">Customer</div>
            <div className="item">
              <span>
                Example customer<small>12 Oak Lane, Bristol</small>
              </span>
            </div>
            <div className="cap">Items</div>
            {[
              ["Bathroom installation", "Labour", "£1,200"],
              ["Radiator installation", "Labour × 2", "£360"],
              ["Materials allowance", "Materials", "£450"],
            ].map(([name, type, price]) => (
              <div className="item" key={name}>
                <span>
                  {name}
                  <small>{type}</small>
                </span>
                <span>{price}</span>
              </div>
            ))}
            <div className="item total">
              <span>Total</span>
              <span>£2,010.00</span>
            </div>
            <div className="send">Send quote</div>
          </div>
        </div>
      </div>
      <div className="hero-stamp display">✓ Done proper</div>
    </div>
  );
}
