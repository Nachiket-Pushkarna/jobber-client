import { ChangeEvent, FC, FormEvent, ReactElement, useEffect, useRef, useState } from 'react';
import Button from 'src/shared/button/button';
import TextInput from 'src/shared/inputs/TextInput';
import Typed from 'typed.js';
import { v4 as uuidv4 } from 'uuid';
import { FaSearch } from 'react-icons/fa';
import { replaceSpacesWithDash } from 'src/shared/utils/utils.service';
import { createSearchParams, NavigateFunction, useNavigate } from 'react-router-dom';

type Category = {
  id: string;
  name: string;
  slug: string;
};

const categories: Category[] = [
  { id: uuidv4(), name: 'Graphics & Design', slug: 'graphics-design' },
  { id: uuidv4(), name: 'Digital Marketing', slug: 'digital-marketing' },
  { id: uuidv4(), name: 'Writing & Translation', slug: 'writing-translation' },
  { id: uuidv4(), name: 'Programming & Tech', slug: 'programming-tech' },
];

const Hero: FC = (): ReactElement => {
  const typedElement = useRef<HTMLSpanElement>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const navigate: NavigateFunction = useNavigate();

  const navigateToSearchPage = (): void => {
    const url = `/gigs/search?${createSearchParams({ query: searchTerm.trim() })}`;
    navigate(url);
  };

  useEffect(() => {
    if (!typedElement.current) return;

    const typed = new Typed(typedElement.current, {
      strings: ['Video Editing', 'Graphic Design', 'Web Development', 'Data Analytics'],
      typeSpeed: 65,
      backSpeed: 35,
      backDelay: 1200,
      startDelay: 300,
      smartBackspace: true,
      loop: true,
      showCursor: true,
      cursorChar: '|',
    });

    return () => typed.destroy();
  }, []);
  return (
    <div className="relative bg-white pb-20 pt-40 dark:bg-gray-900 lg:pt-44">
      <div className="relative m-auto px-6 xl:container md:px-12 lg:px-6">
        <h3 className="mb-4 mt-4 max-w-2xl pb-2 text-center text-2xl font-normal dark:text-white lg:text-left">
          Expert categories: <span ref={typedElement} />
        </h3>
        <h1 className="text-center text-4xl font-black text-blue-900 dark:text-white sm:mx-auto sm:w-10/12 sm:text-5xl md:w-10/12 md:text-5xl lg:w-auto lg:text-left xl:text-7xl">
          Hire expert freelancers <br className="hidden lg:block" />{' '}
          <span className="relative bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-transparent dark:from-blue-400 dark:to-cyan-300">
            for your project
          </span>
          .
        </h1>
        <div className="lg:flex">
          <div className="relative mt-8 space-y-8 text-center sm:mx-auto sm:w-10/12 md:mt-16 md:w-2/3 lg:ml-0 lg:mr-auto lg:w-7/12 lg:text-left">
            <p className="text-gray-700 dark:text-gray-300 sm:text-lg lg:w-11/12">
              Find the right freelance service for your next project.
            </p>

            <div className="flex w-full justify-between gap-6 lg:gap-12">
              <form
                className="mx-auto flex w-full items-center bg-white"
                onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  navigateToSearchPage();
                }}
              >
                <div className="w-full">
                  <TextInput
                    type="search"
                    className="w-full rounded-full px-4 py-1 text-gray-800 focus:outline-none"
                    placeholder="Search"
                    value={searchTerm}
                    onChange={(event: ChangeEvent) => {
                      setSearchTerm((event.target as HTMLInputElement).value);
                      console.log(searchTerm);
                    }}
                  />
                </div>
                <div className="bg-sky-500">
                  <Button
                    type="submit"
                    className="flex h-12 w-12 items-center justify-center text-white"
                    label={<FaSearch className="h-5 w-5" />}
                    onClick={navigateToSearchPage}
                  />
                </div>
              </form>
            </div>

            <div className="flex w-full flex-nowrap gap-2 overflow-x-auto sm:overflow-visible lg:justify-start">
              {categories.map((category) => (
                <div
                  key={category.id}
                  className="min-w-[9rem] flex-1 cursor-pointer rounded-full border border-gray-200 px-4 py-3 duration-300 hover:border-cyan-400 hover:shadow-lg hover:shadow-cyan-600/20 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-cyan-300/30"
                >
                  <a
                    href={`/search/categories/${replaceSpacesWithDash(category.slug)}`}
                    className="block truncate whitespace-nowrap text-center text-sm font-medium dark:text-white"
                  >
                    {category.name}
                  </a>
                </div>
              ))}
            </div>
          </div>
          <div className="-right-10 hidden lg:col-span-2 lg:mt-0 lg:flex">
            <div className="relative w-full">
              <img
                src="https://flowbite.s3.amazonaws.com/blocks/marketing-ui/hero/phone-mockup.png"
                className="relative w-full"
                alt=""
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Hero;
