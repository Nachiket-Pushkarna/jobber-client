import { FC, ReactElement } from 'react';
import HomeSlider from './HomeSlider';
import HomeGigsView from './HomeGigsView';

const Home: FC = ():ReactElement => {
  return (
    <div className="m-auto px-6 w-screen relative min-h-screen xl:container md:px-12 lg:px-6">
      <HomeSlider />
      <HomeGigsView gigs={[]} title='Because you viewed a gig on' subTitle='' category='Programming & Tech' />
    </div>
  )    
};

export default Home;
